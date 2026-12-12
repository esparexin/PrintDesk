import { ApiErrorSchema, SESSION_POLICY, type ErrorCode } from '@printdesk/contracts';
import { getPublicFrontendEnv } from './env';
import { createInFlightTracker } from './requestDedupe';

let activeCsrfToken: string | null = null;
const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;
const tracker = createInFlightTracker();
const fetchImplIds = new WeakMap<typeof fetch, number>();
let nextFetchImplId = 1;

export type ApiClientErrorCode =
  ErrorCode | 'NETWORK_ERROR' | 'ABORTED' | 'TIMEOUT' | 'OFFLINE' | 'EXPIRED';

/**
 * Typed HTTP client error mapped from backend ApiError contracts.
 */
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

export function isRequestAbortedError(error: unknown): boolean {
  return error instanceof ApiClientError && error.code === 'ABORTED';
}

export function toUiErrorMessage(error: unknown, fallback = 'Unexpected error occurred.'): string {
  if (error instanceof ApiClientError || error instanceof Error) return error.message;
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
  return apiBaseUrl ? `${apiBaseUrl.replace(/\/+$/, '')}${path}` : path;
}

function getFetchImplId(fetchFn: typeof fetch): number {
  let id = fetchImplIds.get(fetchFn);
  if (!id) {
    id = nextFetchImplId++;
    fetchImplIds.set(fetchFn, id);
  }
  return id;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | undefined;
  body?: unknown;
  fetchImpl?: typeof fetch | undefined;
  signal?: AbortSignal | undefined;
  timeoutMs?: number | undefined;
  dedupe?: boolean | undefined;
  dedupeContext?: string | undefined;
}

function isNavigatorOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

const HTTP_STATUS_FALLBACKS: Record<number, { code: ApiClientErrorCode; message: string }> = {
  401: { code: 'UNAUTHORIZED', message: 'Your session is not authorized for this action.' },
  403: { code: 'FORBIDDEN', message: 'Access to this request is restricted.' },
  404: { code: 'NOT_FOUND', message: 'Requested PrintDesk resource was not found.' },
  410: { code: 'EXPIRED', message: 'This link or upload session has expired.' },
  503: {
    code: 'SERVICE_UNAVAILABLE',
    message: 'PrintDesk service is temporarily unavailable. Please try again.',
  },
};

async function parseApiResponse<T>(response: Response): Promise<T> {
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

async function executeRawRequest<T>(
  url: string,
  requestInit: RequestInit,
  fetchFn: typeof fetch,
  signal: AbortSignal | undefined,
  timeoutMs: number,
): Promise<T> {
  if (signal?.aborted) throw new ApiClientError(0, 'ABORTED', 'Request cancelled');

  const controller = new AbortController();
  let timedOut = false;
  let externallyAborted = false;
  const onExternalAbort = () => {
    externallyAborted = true;
    controller.abort();
  };
  signal?.addEventListener('abort', onExternalAbort, { once: true });

  const timeoutHandle =
    timeoutMs > 0
      ? globalThis.setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  try {
    const response = await new Promise<Response>((resolve, reject) => {
      const onAbort = () =>
        reject(
          new ApiClientError(
            0,
            timedOut ? 'TIMEOUT' : 'ABORTED',
            timedOut ? 'Request timed out. Please try again.' : 'Request cancelled',
          ),
        );
      controller.signal.addEventListener('abort', onAbort, { once: true });
      fetchFn(url, { ...requestInit, signal: controller.signal }).then(
        (res) => {
          controller.signal.removeEventListener('abort', onAbort);
          resolve(res);
        },
        (err: unknown) => {
          controller.signal.removeEventListener('abort', onAbort);
          reject(err);
        },
      );
    });
    return await parseApiResponse<T>(response);
  } catch (error) {
    if (error instanceof ApiClientError) throw error;
    if (timedOut) throw new ApiClientError(0, 'TIMEOUT', 'Request timed out. Please try again.');
    if (externallyAborted || (error instanceof Error && error.name === 'AbortError')) {
      throw new ApiClientError(0, 'ABORTED', 'Request cancelled');
    }
    if (isNavigatorOffline()) {
      throw new ApiClientError(
        0,
        'OFFLINE',
        'You are offline. Check your internet connection and try again.',
      );
    }
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Unable to connect to the PrintDesk service right now. Please check your connection and try again.',
    );
  } finally {
    if (timeoutHandle !== null) globalThis.clearTimeout(timeoutHandle);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}

/**
 * Executes a credentialed JSON request with timeout, cancellation, and safe in-flight GET dedupe.
 */
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const url = buildApiUrl(path);

  if (method === 'GET' && options.dedupe !== false) {
    const key = `${url}|csrf=${activeCsrfToken ?? ''}|ctx=${options.dedupeContext ?? ''}|f=${getFetchImplId(fetchFn)}`;
    return tracker.run<T>(
      key,
      options.signal,
      () => new ApiClientError(0, 'ABORTED', 'Request cancelled'),
      (sharedSignal) =>
        executeRawRequest<T>(
          url,
          { method: 'GET', credentials: 'include', headers: {} },
          fetchFn,
          sharedSignal,
          timeoutMs,
        ),
    );
  }

  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (activeCsrfToken) headers[SESSION_POLICY.csrfHeaderName] = activeCsrfToken;
  const requestInit: RequestInit = { method, credentials: 'include', headers };
  if (options.body !== undefined) requestInit.body = JSON.stringify(options.body);
  return executeRawRequest<T>(url, requestInit, fetchFn, options.signal, timeoutMs);
}

/**
 * Replaces :param segments inside shared route templates with URL-encoded identifiers.
 */
export function interpolateRoutePath(template: string, params: Record<string, string>): string {
  let resolved = template;
  for (const [key, value] of Object.entries(params)) {
    resolved = resolved.replace(`:${key}`, encodeURIComponent(value));
  }
  return resolved;
}
