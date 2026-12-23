import {
  AUTH_ROUTES,
  AuthSessionResponseSchema,
  AuthUserDtoSchema,
  DeleteAccountResponseSchema,
  RequestEmailChangeResponseSchema,
  RevokeSessionsResponseSchema,
  SessionListResponseSchema,
  type AuthSessionResponse,
  type AuthUserDto,
  type ConfirmEmailChangeInput,
  type DeleteAccountInput,
  type DeleteAccountResponse,
  type RequestEmailChangeInput,
  type RequestEmailChangeResponse,
  type RevokeSessionsResponse,
  type SessionListResponse,
  type UpdateProfileInput,
} from '@printdesk/contracts';
import { apiRequest, setClientCsrfToken } from '../apiClient';

export async function updateAccountProfile(
  input: UpdateProfileInput,
  options?: { signal?: AbortSignal },
): Promise<AuthUserDto> {
  return apiRequest<AuthUserDto>(AUTH_ROUTES.profile, {
    method: 'PATCH',
    body: input,
    responseSchema: AuthUserDtoSchema,
    signal: options?.signal,
  });
}

export async function requestEmailChange(
  input: RequestEmailChangeInput,
  options?: { signal?: AbortSignal },
): Promise<RequestEmailChangeResponse> {
  return apiRequest<RequestEmailChangeResponse>(AUTH_ROUTES.requestEmailChange, {
    method: 'POST',
    body: input,
    responseSchema: RequestEmailChangeResponseSchema,
    signal: options?.signal,
  });
}

export async function confirmEmailChange(
  input: ConfirmEmailChangeInput,
  options?: { signal?: AbortSignal },
): Promise<AuthSessionResponse> {
  const session = await apiRequest<AuthSessionResponse>(AUTH_ROUTES.confirmEmailChange, {
    method: 'POST',
    body: input,
    responseSchema: AuthSessionResponseSchema,
    signal: options?.signal,
  });
  setClientCsrfToken(session.csrfToken);
  return session;
}

export async function listActiveSessions(options?: {
  signal?: AbortSignal;
}): Promise<SessionListResponse> {
  return apiRequest<SessionListResponse>(AUTH_ROUTES.sessions, {
    method: 'GET',
    responseSchema: SessionListResponseSchema,
    dedupe: false,
    signal: options?.signal,
  });
}

export async function revokeUserSession(
  sessionId: string,
  options?: { signal?: AbortSignal },
): Promise<RevokeSessionsResponse> {
  return apiRequest<RevokeSessionsResponse>(
    AUTH_ROUTES.sessionById.replace(':sessionId', encodeURIComponent(sessionId)),
    {
      method: 'DELETE',
      responseSchema: RevokeSessionsResponseSchema,
      signal: options?.signal,
    },
  );
}

export async function revokeOtherUserSessions(options?: {
  signal?: AbortSignal;
}): Promise<RevokeSessionsResponse> {
  return apiRequest<RevokeSessionsResponse>(AUTH_ROUTES.revokeOtherSessions, {
    method: 'POST',
    body: {},
    responseSchema: RevokeSessionsResponseSchema,
    signal: options?.signal,
  });
}

export async function deleteUserAccount(
  input: DeleteAccountInput,
  options?: { signal?: AbortSignal },
): Promise<DeleteAccountResponse> {
  return apiRequest<DeleteAccountResponse>(AUTH_ROUTES.deleteAccount, {
    method: 'DELETE',
    body: input,
    responseSchema: DeleteAccountResponseSchema,
    signal: options?.signal,
  });
}
