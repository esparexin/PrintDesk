import { ApiErrorSchema, SESSION_POLICY, type ErrorCode } from '@printdesk/contracts';
import { getPublicFrontendEnv } from './env';

let activeCsrfToken: string | null = null;

/**
 * Typed HTTP client error mapped from backend ApiError contracts.
 */
export class ApiClientError extends Error {
  readonly statusCode: number;
  readonly code: ErrorCode | 'NETWORK_ERROR';

  constructor(statusCode: number, code: ErrorCode | 'NETWORK_ERROR', message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function toUiErrorMessage(error: unknown, fallback = 'Unexpected error occurred.'): string {
  if (error instanceof ApiClientError || error instanceof Error) {
    return error.message;
  }
  return fallback;
}

export function setClientCsrfToken(token: string | null): void {
  activeCsrfToken = token;
}

export function getClientCsrfToken(): string | null {
  return activeCsrfToken;
}

export function isApiConfigured(): boolean {
  return Boolean(getPublicFrontendEnv().apiBaseUrl);
}

function buildApiUrl(path: string): string {
  const { apiBaseUrl } = getPublicFrontendEnv();
  if (!apiBaseUrl) {
    return path;
  }
  return `${apiBaseUrl.replace(/\/+$/, '')}${path}`;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  fetchImpl?: typeof fetch;
}

/**
 * Executes a credentialed JSON request against the PrintDesk backend API.
 */
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const fetchFn = options.fetchImpl ?? fetch;
  const headers: Record<string, string> = {};

  if (options.body !== undefined) {
    headers['content-type'] = 'application/json';
  }
  if (method !== 'GET' && activeCsrfToken) {
    headers[SESSION_POLICY.csrfHeaderName] = activeCsrfToken;
  }

  const requestInit: RequestInit = {
    method,
    credentials: 'include',
    headers,
  };
  if (options.body !== undefined) {
    requestInit.body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetchFn(buildApiUrl(path), requestInit);
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Unable to connect to the PrintDesk service right now. Please check your connection and try again.',
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = await response.json();
  } catch {
    parsedBody = null;
  }

  if (!response.ok) {
    const apiError = ApiErrorSchema.safeParse(parsedBody);
    if (apiError.success) {
      throw new ApiClientError(response.status, apiError.data.code, apiError.data.message);
    }
    if (response.status === 404) {
      throw new ApiClientError(
        404,
        'NOT_FOUND',
        'Account service is currently unreachable. Please try again later.',
      );
    }
    throw new ApiClientError(
      response.status,
      'INTERNAL_ERROR',
      'Request failed. Please try again.',
    );
  }

  return parsedBody as T;
}
