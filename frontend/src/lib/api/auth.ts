import {
  AUTH_ROUTES,
  type AuthSessionResponse,
  type RequestOtpInput,
  type RequestOtpResponse,
  type SelectShopInput,
  type VerifyOtpInput,
} from '@printdesk/contracts';
import { apiRequest, setClientCsrfToken } from '../apiClient';

export function requestOtp(input: RequestOtpInput): Promise<RequestOtpResponse> {
  return apiRequest<RequestOtpResponse>(AUTH_ROUTES.requestOtp, {
    method: 'POST',
    body: input,
  });
}

export async function verifyOtp(input: VerifyOtpInput): Promise<AuthSessionResponse> {
  const session = await apiRequest<AuthSessionResponse>(AUTH_ROUTES.verifyOtp, {
    method: 'POST',
    body: input,
  });
  setClientCsrfToken(session.csrfToken);
  return session;
}

export async function getAuthSession(): Promise<AuthSessionResponse> {
  const session = await apiRequest<AuthSessionResponse>(AUTH_ROUTES.me);
  setClientCsrfToken(session.csrfToken);
  return session;
}

export async function selectActiveShop(input: SelectShopInput): Promise<AuthSessionResponse> {
  const session = await apiRequest<AuthSessionResponse>(AUTH_ROUTES.selectShop, {
    method: 'POST',
    body: input,
  });
  setClientCsrfToken(session.csrfToken);
  return session;
}

export async function logoutSession(): Promise<void> {
  await apiRequest<{ ok: true }>(AUTH_ROUTES.logout, {
    method: 'POST',
    body: {},
  });
  setClientCsrfToken(null);
}
