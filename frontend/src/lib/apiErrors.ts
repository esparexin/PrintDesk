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

const ERROR_TITLES: Readonly<Record<string, string>> = {
  OFFLINE: 'You are offline',
  TIMEOUT: 'Server startup or request timeout',
  NETWORK_ERROR: 'Unable to reach PrintDesk server',
  VALIDATION_ERROR: 'Invalid request input',
  UNAUTHORIZED: 'Sign in required',
  FORBIDDEN: 'Access restricted',
  NOT_FOUND: 'Resource not found',
  METHOD_NOT_ALLOWED: 'Action not supported',
  CONFLICT: 'Request conflict',
  EXPIRED: 'Link or session expired',
  PAYLOAD_TOO_LARGE: 'Upload limit exceeded',
  UNPROCESSABLE_ENTITY: 'Unable to process request',
  RATE_LIMITED: 'Too many requests',
  INTERNAL_ERROR: 'Something went wrong',
  BAD_GATEWAY: 'Server starting up',
  SERVICE_UNAVAILABLE: 'Service temporarily unavailable',
  GATEWAY_TIMEOUT: 'Server response timed out',
};

const RETRYABLE_ERROR_CODES = new Set<string>([
  'NETWORK_ERROR',
  'TIMEOUT',
  'OFFLINE',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
  'BAD_GATEWAY',
  'SERVICE_UNAVAILABLE',
  'GATEWAY_TIMEOUT',
]);

const AUTO_TRANSIENT_CODES = new Set<string>([
  'NETWORK_ERROR',
  'BAD_GATEWAY',
  'SERVICE_UNAVAILABLE',
  'GATEWAY_TIMEOUT',
]);

export interface HttpErrorPresentation {
  title: string;
  message: string;
  statusCode?: number | undefined;
  code?: ApiClientErrorCode | undefined;
  retryable: boolean;
  requiresAuth: boolean;
  retryAfterSeconds?: number | undefined;
  requestId?: string | undefined;
}

export function isRetryableTransientError(error: unknown): boolean {
  return error instanceof ApiClientError && AUTO_TRANSIENT_CODES.has(error.code);
}

/** Resolves a sanitized, contract-backed UI presentation for any HTTP or network error. */
export function resolveHttpErrorPresentation(
  error: unknown,
  fallbackTitle = 'Unable to complete request',
  fallbackMessage = 'Unexpected error occurred. Please try again.',
): HttpErrorPresentation {
  if (error instanceof ApiClientError) {
    return {
      title: ERROR_TITLES[error.code] ?? fallbackTitle,
      message: toUiErrorMessage(error, fallbackMessage),
      ...(error.statusCode > 0 ? { statusCode: error.statusCode } : {}),
      code: error.code,
      retryable: RETRYABLE_ERROR_CODES.has(error.code),
      requiresAuth: error.code === 'UNAUTHORIZED' || error.statusCode === 401,
      retryAfterSeconds: error.retryAfterSeconds,
      requestId: error.requestId,
    };
  }
  const digest =
    typeof error === 'object' &&
    error !== null &&
    'digest' in error &&
    typeof error.digest === 'string'
      ? error.digest
      : undefined;
  return {
    title: fallbackTitle,
    message: fallbackMessage,
    retryable: true,
    requiresAuth: false,
    ...(digest ? { requestId: digest } : {}),
  };
}

export function getUnavailableSessionTitle(
  errorKind: UiErrorKind | null | undefined,
  defaultTitle = 'Account service unavailable',
): string {
  return (errorKind ? SESSION_ERROR_TITLES[errorKind] : undefined) ?? defaultTitle;
}

function parseRetryAfterSeconds(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  if (/^\d+$/.test(trimmed)) return Number.parseInt(trimmed, 10) || undefined;
  const timestamp = Date.parse(trimmed);
  if (Number.isNaN(timestamp)) return undefined;
  const diffSec = Math.ceil((timestamp - Date.now()) / 1000);
  return diffSec > 0 ? diffSec : undefined;
}

export type ResponseSchema<T> = { parse(input: unknown): T };

export async function parseApiResponse<T>(
  response: Response,
  responseSchema?: ResponseSchema<T>,
): Promise<T> {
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
    const fallbackMsg = HTTP_ERROR_STATUS_MAP[500]?.defaultMessage ?? 'Request failed.';
    throw new ApiClientError(
      response.status,
      mapped?.code ?? 'INTERNAL_ERROR',
      mapped?.defaultMessage ?? fallbackMsg,
      { retryAfterSeconds },
    );
  }
  if (!responseSchema) return parsedBody as T;
  try {
    return responseSchema.parse(parsedBody);
  } catch {
    throw new ApiClientError(
      response.status || 500,
      'INTERNAL_ERROR',
      'Unexpected server response format. Please try again.',
    );
  }
}
