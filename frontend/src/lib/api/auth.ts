import {
  AUTH_ROUTES,
  type AuthSessionResponse,
  type LogoutResponse,
  type RequestOtpInput,
  type RequestOtpResponse,
  type SelectShopInput,
  type VerifyOtpInput,
} from '@printdesk/contracts';
import { apiRequest, setClientCsrfToken } from '../apiClient';

export function requestOtp(
  input: RequestOtpInput,
  options?: { signal?: AbortSignal },
): Promise<RequestOtpResponse> {
  return apiRequest<RequestOtpResponse>(AUTH_ROUTES.requestOtp, {
    method: 'POST',
    body: input,
    signal: options?.signal,
  });
}

export async function verifyOtp(
  input: VerifyOtpInput,
  options?: { signal?: AbortSignal },
): Promise<AuthSessionResponse> {
  const session = await apiRequest<AuthSessionResponse>(AUTH_ROUTES.verifyOtp, {
    method: 'POST',
    body: input,
    signal: options?.signal,
  });
  setClientCsrfToken(session.csrfToken);
  return session;
}

export async function getAuthSession(options?: {
  signal?: AbortSignal;
  retryAttempts?: number;
}): Promise<AuthSessionResponse> {
  const session = await apiRequest<AuthSessionResponse>(AUTH_ROUTES.me, {
    signal: options?.signal,
    retryAttempts: options?.retryAttempts,
  });
  setClientCsrfToken(session.csrfToken);
  return session;
}

export async function selectActiveShop(
  input: SelectShopInput,
  options?: { signal?: AbortSignal },
): Promise<AuthSessionResponse> {
  const session = await apiRequest<AuthSessionResponse>(AUTH_ROUTES.selectShop, {
    method: 'POST',
    body: input,
    signal: options?.signal,
  });
  setClientCsrfToken(session.csrfToken);
  return session;
}

export async function logoutSession(): Promise<void> {
  await apiRequest<LogoutResponse>(AUTH_ROUTES.logout, {
    method: 'POST',
    body: {},
  });
  setClientCsrfToken(null);
}
