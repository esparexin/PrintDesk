import {
  ApiErrorSchema,
  HTTP_ERROR_STATUS_MAP,
  type ApiErrorFieldErrors,
  type ErrorCode,
} from '@printdesk/contracts';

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
  PAYLOAD_TOO_LARGE: 'validation',
  UNPROCESSABLE_ENTITY: 'validation',
  UNAUTHORIZED: 'unauthorized',
  FORBIDDEN: 'forbidden',
  EXPIRED: 'expired',
  CONFLICT: 'conflict',
  BAD_GATEWAY: 'service_unavailable',
  SERVICE_UNAVAILABLE: 'service_unavailable',
  GATEWAY_TIMEOUT: 'service_unavailable',
  RATE_LIMITED: 'rate_limited',
};

export interface ApiClientErrorOptions {
  fieldErrors?: ApiErrorFieldErrors | undefined;
  retryAfterSeconds?: number | undefined;
  requestId?: string | undefined;
}

/** Typed HTTP client error mapped from backend ApiError contracts. */
export class ApiClientError extends Error {
  readonly statusCode: number;
  readonly code: ApiClientErrorCode;
  readonly fieldErrors?: ApiErrorFieldErrors | undefined;
  readonly retryAfterSeconds?: number | undefined;
  readonly requestId?: string | undefined;

  constructor(
    statusCode: number,
    code: ApiClientErrorCode,
    message: string,
    options?: ApiClientErrorOptions,
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
    this.fieldErrors = options?.fieldErrors;
    this.retryAfterSeconds = options?.retryAfterSeconds;
    this.requestId = options?.requestId;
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
  if (error instanceof ApiClientError) {
    if (
      error.code === 'RATE_LIMITED' &&
      error.retryAfterSeconds &&
      !/\b\d+\s*s(ec|econds?)?\b/i.test(error.message)
    ) {
      return `${error.message} (Try again in ${error.retryAfterSeconds}s.)`;
    }
    return error.message;
  }
  if (error instanceof Error) return error.message;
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

function parseRetryAfterSeconds(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  if (/^\d+$/.test(trimmed)) {
    const parsed = Number.parseInt(trimmed, 10);
    return parsed > 0 ? parsed : undefined;
  }
  const timestamp = Date.parse(trimmed);
  if (Number.isNaN(timestamp)) return undefined;
  const diffSec = Math.ceil((timestamp - Date.now()) / 1000);
  return diffSec > 0 ? diffSec : undefined;
}

export async function parseApiResponse<T>(response: Response): Promise<T> {
  const retryAfterSeconds = parseRetryAfterSeconds(response.headers.get('retry-after'));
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
      throw new ApiClientError(response.status, code, apiError.data.message, {
        fieldErrors: apiError.data.fieldErrors,
        retryAfterSeconds: apiError.data.retryAfterSeconds ?? retryAfterSeconds,
        requestId: apiError.data.requestId,
      });
    }
    const mapped = HTTP_ERROR_STATUS_MAP[response.status];
    if (mapped) {
      throw new ApiClientError(response.status, mapped.code, mapped.defaultMessage, {
        retryAfterSeconds,
      });
    }
    throw new ApiClientError(
      response.status,
      'INTERNAL_ERROR',
      HTTP_ERROR_STATUS_MAP[500]?.defaultMessage ?? 'Request failed. Please try again.',
      { retryAfterSeconds },
    );
  }
  return parsedBody as T;
}
