import { ApiErrorSchema, type ErrorCode } from '@printdesk/contracts';

export type ApiClientErrorCode =
  ErrorCode | 'NETWORK_ERROR' | 'ABORTED' | 'TIMEOUT' | 'OFFLINE' | 'EXPIRED';

export type UiErrorKind =
  | 'validation'
  | 'network'
  | 'timeout'
  | 'offline'
  | 'cancelled'
  | 'unauthorized'
  | 'forbidden'
  | 'expired'
  | 'conflict'
  | 'rate_limited'
  | 'service_unavailable'
  | 'server';

const ERROR_KIND_MAP: Record<string, UiErrorKind> = {
  ABORTED: 'cancelled',
  OFFLINE: 'offline',
  TIMEOUT: 'timeout',
  NETWORK_ERROR: 'network',
  VALIDATION_ERROR: 'validation',
  UNAUTHORIZED: 'unauthorized',
  FORBIDDEN: 'forbidden',
  EXPIRED: 'expired',
  CONFLICT: 'conflict',
  SERVICE_UNAVAILABLE: 'service_unavailable',
  RATE_LIMITED: 'rate_limited',
};

const HTTP_STATUS_FALLBACKS: Record<number, { code: ApiClientErrorCode; message: string }> = {
  401: { code: 'UNAUTHORIZED', message: 'Your session is not authorized for this action.' },
  403: { code: 'FORBIDDEN', message: 'Access to this request is restricted.' },
  404: { code: 'NOT_FOUND', message: 'Requested PrintDesk resource was not found.' },
  410: { code: 'EXPIRED', message: 'This link or upload session has expired.' },
  429: { code: 'RATE_LIMITED', message: 'Too many requests. Please wait a moment and try again.' },
  502: {
    code: 'SERVICE_UNAVAILABLE',
    message: 'PrintDesk server is starting up or restarting. Please try again in a few seconds.',
  },
  503: {
    code: 'SERVICE_UNAVAILABLE',
    message: 'PrintDesk service is temporarily unavailable. Please try again.',
  },
  504: {
    code: 'SERVICE_UNAVAILABLE',
    message: 'PrintDesk server took too long to respond while waking up. Please try again.',
  },
};

/** Typed HTTP client error mapped from backend ApiError contracts. */
export class ApiClientError extends Error {
  readonly statusCode: number;
  readonly code: ApiClientErrorCode;

  constructor(statusCode: number, code: ApiClientErrorCode, message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function classifyApiErrorKind(error: unknown): UiErrorKind {
  if (!(error instanceof ApiClientError)) return 'server';
  return ERROR_KIND_MAP[error.code] ?? (error.statusCode === 410 ? 'expired' : 'server');
}

export function isRequestAbortedError(error: unknown): boolean {
  return error instanceof ApiClientError && error.code === 'ABORTED';
}

export function toUiErrorMessage(error: unknown, fallback = 'Unexpected error occurred.'): string {
  if (error instanceof ApiClientError || error instanceof Error) return error.message;
  return fallback;
}

const SESSION_ERROR_TITLES: Partial<Record<UiErrorKind, string>> = {
  offline: 'You are offline',
  timeout: 'Server startup or request timeout',
  network: 'Unable to reach PrintDesk server',
  rate_limited: 'Too many requests',
};

export function getUnavailableSessionTitle(
  errorKind: UiErrorKind | null | undefined,
  defaultTitle = 'Account service unavailable',
): string {
  return (errorKind ? SESSION_ERROR_TITLES[errorKind] : undefined) ?? defaultTitle;
}

export async function parseApiResponse<T>(response: Response): Promise<T> {
  let parsedBody: unknown;
  try {
    parsedBody = await response.json();
  } catch {
    parsedBody = null;
  }
  if (!response.ok) {
    const apiError = ApiErrorSchema.safeParse(parsedBody);
    if (apiError.success) {
      const code = response.status === 410 ? 'EXPIRED' : apiError.data.code;
      throw new ApiClientError(response.status, code, apiError.data.message);
    }
    const mapped = HTTP_STATUS_FALLBACKS[response.status];
    if (mapped) {
      throw new ApiClientError(response.status, mapped.code, mapped.message);
    }
    throw new ApiClientError(
      response.status,
      'INTERNAL_ERROR',
      'Request failed. Please try again.',
    );
  }
  return parsedBody as T;
}
