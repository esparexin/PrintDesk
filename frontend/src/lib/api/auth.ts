import {
  AUTH_ROUTES,
  AuthSessionResponseSchema,
  LogoutResponseSchema,
  RequestOtpResponseSchema,
  type AuthSessionResponse,
  type LogoutResponse,
  type RequestOtpInput,
  type RequestOtpResponse,
  type SelectShopInput,
  type VerifyOtpInput,
} from '@printdesk/contracts';
import { apiRequest, setClientCsrfToken } from '../apiClient';

/** Fast single-shot probe for public auth pages where the login form renders immediately. */
export const AUTH_BACKGROUND_SESSION_POLICY = {
  timeoutMs: 8_000,
  retryAttempts: 0,
} as const;

/** Protected routes (/dashboard, /admin) allow cold-start headroom plus one transient retry. */
export const AUTH_REQUIRED_SESSION_POLICY = {
  timeoutMs: 20_000,
  retryAttempts: 1,
} as const;

/** Scoped timeout for OTP request/verify mutations so Render cold starts do not abort at 15s. */
export const AUTH_MUTATION_TIMEOUT_MS = 25_000;

export function requestOtp(
  input: RequestOtpInput,
  options?: { signal?: AbortSignal },
): Promise<RequestOtpResponse> {
  return apiRequest<RequestOtpResponse>(AUTH_ROUTES.requestOtp, {
    method: 'POST',
    body: input,
    responseSchema: RequestOtpResponseSchema,
    signal: options?.signal,
    timeoutMs: AUTH_MUTATION_TIMEOUT_MS,
  });
}

export async function verifyOtp(
  input: VerifyOtpInput,
  options?: { signal?: AbortSignal },
): Promise<AuthSessionResponse> {
  const session = await apiRequest<AuthSessionResponse>(AUTH_ROUTES.verifyOtp, {
    method: 'POST',
    body: input,
    responseSchema: AuthSessionResponseSchema,
    signal: options?.signal,
    timeoutMs: AUTH_MUTATION_TIMEOUT_MS,
  });
  setClientCsrfToken(session.csrfToken);
  return session;
}

export function getAuthSession(options?: {
  signal?: AbortSignal;
  retryAttempts?: number;
  timeoutMs?: number;
}): Promise<AuthSessionResponse> {
  return apiRequest<AuthSessionResponse>(AUTH_ROUTES.me, {
    responseSchema: AuthSessionResponseSchema,
    signal: options?.signal,
    retryAttempts: options?.retryAttempts,
    timeoutMs: options?.timeoutMs,
  });
}

export async function selectActiveShop(
  input: SelectShopInput,
  options?: { signal?: AbortSignal },
): Promise<AuthSessionResponse> {
  const session = await apiRequest<AuthSessionResponse>(AUTH_ROUTES.selectShop, {
    method: 'POST',
    body: input,
    responseSchema: AuthSessionResponseSchema,
    signal: options?.signal,
  });
  setClientCsrfToken(session.csrfToken);
  return session;
}

export async function logoutSession(): Promise<void> {
  await apiRequest<LogoutResponse>(AUTH_ROUTES.logout, {
    method: 'POST',
    body: {},
    responseSchema: LogoutResponseSchema,
  });
  setClientCsrfToken(null);
}
