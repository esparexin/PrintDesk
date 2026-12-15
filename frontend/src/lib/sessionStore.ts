import type {
  AuthSessionResponse,
  MembershipSummaryDto,
  ShopDetailDto,
} from '@printdesk/contracts';
import { getAuthSession } from './api/auth';
import {
  ApiClientError,
  classifyApiErrorKind,
  isApiConfigured,
  isRequestAbortedError,
  setClientCsrfToken,
  toUiErrorMessage,
  type UiErrorKind,
} from './apiClient';

export const SESSION_UNAVAILABLE_MESSAGE =
  'Account service is temporarily unavailable. Please try again shortly.';

export interface AuthSessionSnapshot {
  session: AuthSessionResponse | null;
  loading: boolean;
  error: string | null;
  errorKind: UiErrorKind | null;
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

function createInitialSnapshot(): AuthSessionSnapshot {
  const configured = isApiConfigured();
  return {
    session: null,
    loading: configured,
    error: configured ? null : SESSION_UNAVAILABLE_MESSAGE,
    errorKind: configured ? null : 'service_unavailable',
    backendUnavailable: !configured,
    initialized: false,
  };
}

let snapshot: AuthSessionSnapshot = createInitialSnapshot();
let sessionEpoch = 0;
let inFlightFetch: Promise<AuthSessionResponse | null> | null = null;
let inFlightController: AbortController | null = null;
const listeners = new Set<() => void>();

function emitSnapshot(next: AuthSessionSnapshot): void {
  snapshot = next;
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeAuthSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAuthSessionSnapshot(): AuthSessionSnapshot {
  return snapshot;
}

export function commitAuthSession(session: AuthSessionResponse): void {
  sessionEpoch += 1;
  inFlightController?.abort();
  inFlightController = null;
  inFlightFetch = null;
  setClientCsrfToken(session.csrfToken);
  emitSnapshot({
    session,
    loading: false,
    error: null,
    errorKind: null,
    backendUnavailable: false,
    initialized: true,
  });
}

export function clearAuthSessionState(error: string | null = null): void {
  sessionEpoch += 1;
  inFlightController?.abort();
  inFlightController = null;
  inFlightFetch = null;
  setClientCsrfToken(null);
  emitSnapshot({
    session: LOGGED_OUT_SESSION,
    loading: false,
    error,
    errorKind: null,
    backendUnavailable: false,
    initialized: true,
  });
}

export function setAuthSessionError(error: string | null): void {
  emitSnapshot({ ...snapshot, error });
}

export function resolveAuthOrUiError(err: unknown, fallback: string): string | null {
  if (err instanceof ApiClientError && err.statusCode === 401) {
    clearAuthSessionState(toUiErrorMessage(err, 'Session expired. Please sign in again.'));
    return null;
  }
  return toUiErrorMessage(err, fallback);
}

export function upsertMembershipInSession(
  membership: MembershipSummaryDto,
  preferredShopId?: string,
): void {
  if (!snapshot.session) return;
  const exists = snapshot.session.memberships.some((m) => m.shopId === membership.shopId);
  const memberships = exists
    ? snapshot.session.memberships.map((m) => (m.shopId === membership.shopId ? membership : m))
    : [...snapshot.session.memberships, membership];
  emitSnapshot({
    ...snapshot,
    session: {
      ...snapshot.session,
      activeShopId: preferredShopId ?? (exists ? snapshot.session.activeShopId : membership.shopId),
      memberships,
    },
  });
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

function emitUnavailable(error: string, errorKind: UiErrorKind): null {
  setClientCsrfToken(null);
  emitSnapshot({
    session: null,
    loading: false,
    error,
    errorKind,
    backendUnavailable: true,
    initialized: false,
  });
  return null;
}

export async function ensureAuthSession(options?: {
  force?: boolean;
}): Promise<AuthSessionResponse | null> {
  const force = options?.force ?? false;
  if (!isApiConfigured()) {
    return emitUnavailable(SESSION_UNAVAILABLE_MESSAGE, 'service_unavailable');
  }
  if (!force && snapshot.initialized && !snapshot.backendUnavailable) return snapshot.session;
  if (!force && inFlightFetch) return inFlightFetch;

  if (force) {
    sessionEpoch += 1;
    inFlightController?.abort();
    inFlightController = null;
    inFlightFetch = null;
  }

  const requestEpoch = sessionEpoch;
  const controller = new AbortController();
  inFlightController = controller;
  emitSnapshot({
    ...snapshot,
    loading: true,
    error: null,
    errorKind: null,
    backendUnavailable: false,
  });

  const promise = (async (): Promise<AuthSessionResponse | null> => {
    try {
      const data = await getAuthSession({ signal: controller.signal });
      if (requestEpoch !== sessionEpoch) {
        setClientCsrfToken(snapshot.session?.csrfToken ?? null);
        return snapshot.session;
      }
      setClientCsrfToken(data.csrfToken);
      emitSnapshot({
        session: data,
        loading: false,
        error: null,
        errorKind: null,
        backendUnavailable: false,
        initialized: true,
      });
      return data;
    } catch (err) {
      if (isRequestAbortedError(err) || requestEpoch !== sessionEpoch) {
        setClientCsrfToken(snapshot.session?.csrfToken ?? null);
        return snapshot.session;
      }
      return emitUnavailable(
        toUiErrorMessage(err, SESSION_UNAVAILABLE_MESSAGE),
        classifyApiErrorKind(err),
      );
    } finally {
      if (inFlightController === controller) {
        inFlightController = null;
        inFlightFetch = null;
      }
    }
  })();

  inFlightFetch = promise;
  return promise;
}

export function updateAuthUserInSession(user: NonNullable<AuthSessionResponse['user']>): void {
  if (!snapshot.session) return;
  emitSnapshot({
    ...snapshot,
    session: {
      ...snapshot.session,
      user,
    },
  });
}

export function resetAuthSessionStoreForTests(): void {
  sessionEpoch += 1;
  inFlightController?.abort();
  inFlightController = null;
  inFlightFetch = null;
  setClientCsrfToken(null);
  snapshot = createInitialSnapshot();
  for (const listener of listeners) {
    listener();
  }
}
