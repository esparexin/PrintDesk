import type {
  AuthSessionResponse,
  MembershipSummaryDto,
  ShopDetailDto,
} from '@printdesk/contracts';
import {
  AUTH_BACKGROUND_SESSION_POLICY,
  AUTH_REQUIRED_SESSION_POLICY,
  getAuthSession,
} from './api/auth';
import {
  ApiClientError,
  classifyApiErrorKind,
  isApiConfigured,
  isRequestAbortedError,
  setClientCsrfToken,
  toUiErrorMessage,
  type UiErrorKind,
} from './apiClient';
import { broadcastAuthSyncEvent } from './authSync';

export const SESSION_UNAVAILABLE_MESSAGE =
  'Account service is temporarily unavailable. Please try again shortly.';
export const SESSION_EXPIRED_MESSAGE = 'Your session expired. Please sign in again.';
export const AUTH_REVALIDATE_COOLDOWN_MS = 300_000;
const AUTH_RECOVERY_COOLDOWN_MS = 30_000;

export interface AuthSessionSnapshot {
  session: AuthSessionResponse | null;
  loading: boolean;
  error: string | null;
  errorKind: UiErrorKind | null;
  errorDetail: unknown;
  backendUnavailable: boolean;
  initialized: boolean;
}

const LOGGED_OUT_SESSION: AuthSessionResponse = {
  authenticated: false,
  user: null,
  activeShopId: null,
  memberships: [],
  csrfToken: null,
  isSuperAdmin: false,
};

function buildSnapshot(overrides: Partial<AuthSessionSnapshot>): AuthSessionSnapshot {
  return {
    session: null,
    loading: false,
    error: null,
    errorKind: null,
    errorDetail: null,
    backendUnavailable: false,
    initialized: false,
    ...overrides,
  };
}

function createInitialSnapshot(): AuthSessionSnapshot {
  if (isApiConfigured()) return buildSnapshot({ loading: true });
  return buildSnapshot({
    error: SESSION_UNAVAILABLE_MESSAGE,
    errorKind: 'service_unavailable',
    backendUnavailable: true,
  });
}

let snapshot: AuthSessionSnapshot = createInitialSnapshot();
let sessionEpoch = 0;
let lastValidatedAt = 0;
let lastAttemptedAt = 0;
let inFlightFetch: Promise<AuthSessionResponse | null> | null = null;
let inFlightController: AbortController | null = null;
let inFlightIsBackground = false;
const listeners = new Set<() => void>();

function emitSnapshot(next: AuthSessionSnapshot): void {
  snapshot = next;
  for (const listener of listeners) listener();
}

function resetInFlightSession(): void {
  sessionEpoch += 1;
  inFlightController?.abort();
  inFlightController = inFlightFetch = null;
  inFlightIsBackground = false;
}

function emitReadySnapshot(
  session: AuthSessionResponse,
  error: string | null = null,
  errorKind: UiErrorKind | null = null,
): void {
  setClientCsrfToken(session.csrfToken);
  emitSnapshot(buildSnapshot({ session, error, errorKind, initialized: true }));
}

export function subscribeAuthSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getAuthSessionSnapshot(): AuthSessionSnapshot {
  return snapshot;
}

export function commitAuthSession(
  session: AuthSessionResponse,
  options?: { broadcast?: 'SIGNED_IN' | 'SHOP_SWITCHED' | false },
): void {
  resetInFlightSession();
  lastValidatedAt = lastAttemptedAt = Date.now();
  emitReadySnapshot(session);
  if (options?.broadcast !== false) broadcastAuthSyncEvent(options?.broadcast ?? 'SIGNED_IN');
}

export function clearAuthSessionState(
  error: string | null = null,
  options?: { broadcast?: boolean; errorKind?: UiErrorKind | null },
): void {
  resetInFlightSession();
  lastValidatedAt = lastAttemptedAt = 0;
  emitReadySnapshot(LOGGED_OUT_SESSION, error, options?.errorKind ?? null);
  if (options?.broadcast !== false) broadcastAuthSyncEvent('SIGNED_OUT');
}

export function setAuthSessionError(error: string | null): void {
  emitSnapshot({ ...snapshot, error, ...(error === null ? { errorKind: null } : {}) });
}

export function revalidateAuthSessionIfStale(
  cooldownMs = AUTH_REVALIDATE_COOLDOWN_MS,
  options?: { background?: boolean },
): void {
  if (inFlightFetch || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
  const recoverMs = Math.min(cooldownMs, AUTH_RECOVERY_COOLDOWN_MS);
  const canRecover = snapshot.backendUnavailable && Date.now() - lastAttemptedAt >= recoverMs;
  const canRefresh =
    snapshot.initialized &&
    Boolean(snapshot.session?.authenticated) &&
    Date.now() - lastValidatedAt >= cooldownMs;
  if (canRecover || canRefresh) {
    void ensureAuthSession({ force: true, ...(options?.background ? { background: true } : {}) });
  }
}

export function resolveAuthOrUiError(err: unknown, fallback: string): string | null {
  if (err instanceof ApiClientError && err.statusCode === 401) {
    clearAuthSessionState(toUiErrorMessage(err, SESSION_EXPIRED_MESSAGE));
    return null;
  }
  if (err instanceof ApiClientError && err.statusCode === 403) revalidateAuthSessionIfStale(5_000);
  return toUiErrorMessage(err, fallback);
}

export function upsertMembershipInSession(m: MembershipSummaryDto, preferredShopId?: string): void {
  if (!snapshot.session) return;
  const exists = snapshot.session.memberships.some((item) => item.shopId === m.shopId);
  const memberships = exists
    ? snapshot.session.memberships.map((item) => (item.shopId === m.shopId ? m : item))
    : [...snapshot.session.memberships, m];
  const activeShopId = preferredShopId ?? (exists ? snapshot.session.activeShopId : m.shopId);
  emitSnapshot({ ...snapshot, session: { ...snapshot.session, activeShopId, memberships } });
}

export function updateShopSummaryInSession(updated: ShopDetailDto): void {
  upsertMembershipInSession({
    shopId: updated.id,
    shopName: updated.name,
    shopSlug: updated.slug,
    role: updated.myRole,
    shopActive: updated.isActive,
  });
}

function emitUnavailable(error: string, errorKind: UiErrorKind, errorDetail: unknown = null): null {
  const active = snapshot.session?.authenticated ? snapshot.session : null;
  if (!active) setClientCsrfToken(null);
  const base = { session: active, error: active ? null : error, errorKind, errorDetail };
  emitSnapshot(buildSnapshot({ ...base, backendUnavailable: true, initialized: Boolean(active) }));
  return null;
}

export async function ensureAuthSession(options?: {
  force?: boolean;
  background?: boolean;
}): Promise<AuthSessionResponse | null> {
  const force = options?.force ?? false;
  const background = options?.background ?? false;
  if (!isApiConfigured())
    return emitUnavailable(SESSION_UNAVAILABLE_MESSAGE, 'service_unavailable');
  if (!force && snapshot.initialized && !snapshot.backendUnavailable) return snapshot.session;
  if (!force && inFlightFetch && (!inFlightIsBackground || background)) return inFlightFetch;
  if (force || (inFlightFetch && inFlightIsBackground && !background)) resetInFlightSession();

  const prevAuthenticated = Boolean(snapshot.session?.authenticated);
  const requestEpoch = sessionEpoch;
  const controller = new AbortController();
  const policy = background ? AUTH_BACKGROUND_SESSION_POLICY : AUTH_REQUIRED_SESSION_POLICY;
  inFlightController = controller;
  inFlightIsBackground = background;
  emitSnapshot(
    buildSnapshot({ session: snapshot.session, loading: true, initialized: snapshot.initialized }),
  );

  inFlightFetch = (async (): Promise<AuthSessionResponse | null> => {
    try {
      const data = await getAuthSession({ signal: controller.signal, ...policy });
      if (requestEpoch !== sessionEpoch) return snapshot.session;
      lastValidatedAt = lastAttemptedAt = Date.now();
      const expired = prevAuthenticated && !data.authenticated;
      emitReadySnapshot(
        data,
        expired ? SESSION_EXPIRED_MESSAGE : null,
        expired ? 'unauthorized' : null,
      );
      return data;
    } catch (err) {
      if (isRequestAbortedError(err) || requestEpoch !== sessionEpoch) return snapshot.session;
      lastAttemptedAt = Date.now();
      return emitUnavailable(
        toUiErrorMessage(err, SESSION_UNAVAILABLE_MESSAGE),
        classifyApiErrorKind(err),
        err,
      );
    } finally {
      if (inFlightController === controller) {
        inFlightController = inFlightFetch = null;
        inFlightIsBackground = false;
      }
    }
  })();
  return inFlightFetch;
}

export function updateAuthUserInSession(user: NonNullable<AuthSessionResponse['user']>): void {
  if (snapshot.session) emitSnapshot({ ...snapshot, session: { ...snapshot.session, user } });
}

export function resetAuthSessionStoreForTests(): void {
  resetInFlightSession();
  lastValidatedAt = lastAttemptedAt = 0;
  setClientCsrfToken(null);
  snapshot = createInitialSnapshot();
  for (const listener of listeners) listener();
}
