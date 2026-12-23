import { SESSION_POLICY } from '@printdesk/contracts';
import {
  ApiClientError,
  classifyApiErrorKind,
  isRequestAbortedError,
  isRetryableTransientError,
  parseApiResponse,
  toUiErrorMessage,
  type ResponseSchema,
  type UiErrorKind,
} from './apiErrors';
import { getPublicFrontendEnv } from './env';
import { reportOfflineFromRequest, runWithTransientRetry } from './networkStore';
import { createInFlightTracker } from './requestDedupe';

export {
  ApiClientError,
  classifyApiErrorKind,
  isRequestAbortedError,
  toUiErrorMessage,
  type UiErrorKind,
};

let activeCsrfToken: string | null = null;
const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;
const tracker = createInFlightTracker();
const fetchImplIds = new WeakMap<typeof fetch, number>();
let nextFetchImplId = 1;

export function setClientCsrfToken(token: string | null): void {
  activeCsrfToken = token;
}

export function getClientCsrfToken(): string | null {
  return activeCsrfToken;
}

export function isApiConfigured(): boolean {
  return Boolean(getPublicFrontendEnv().apiBaseUrl);
}

export function buildApiUrl(path: string): string {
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

export interface ApiRequestOptions<T = unknown> {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | undefined;
  body?: unknown;
  responseSchema?: ResponseSchema<T> | undefined;
  fetchImpl?: typeof fetch | undefined;
  signal?: AbortSignal | undefined;
  timeoutMs?: number | undefined;
  dedupe?: boolean | undefined;
  dedupeContext?: string | undefined;
  retryAttempts?: number | undefined;
}

async function executeRawFetch(
  url: string,
  requestInit: RequestInit,
  fetchFn: typeof fetch,
  signal: AbortSignal | undefined,
  timeoutMs: number,
): Promise<Response> {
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
    return await new Promise<Response>((resolve, reject) => {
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
  } catch (error) {
    if (error instanceof ApiClientError) throw error;
    if (timedOut) throw new ApiClientError(0, 'TIMEOUT', 'Request timed out. Please try again.');
    if (externallyAborted || (error instanceof Error && error.name === 'AbortError')) {
      throw new ApiClientError(0, 'ABORTED', 'Request cancelled');
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      reportOfflineFromRequest();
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

async function executeRawRequest<T>(
  url: string,
  requestInit: RequestInit,
  fetchFn: typeof fetch,
  opts: {
    signal: AbortSignal | undefined;
    timeoutMs: number;
    retryAttempts?: number;
    responseSchema?: ResponseSchema<T> | undefined;
  },
): Promise<T> {
  return runWithTransientRetry(
    async () =>
      parseApiResponse<T>(
        await executeRawFetch(url, requestInit, fetchFn, opts.signal, opts.timeoutMs),
        opts.responseSchema,
      ),
    {
      retryAttempts: opts.retryAttempts ?? 0,
      signal: opts.signal,
      shouldRetry: isRetryableTransientError,
      getRetryAfterSeconds: (err) =>
        err instanceof ApiClientError ? err.retryAfterSeconds : undefined,
      createAbortedError: () => new ApiClientError(0, 'ABORTED', 'Request cancelled'),
    },
  );
}

/** Fetches an authenticated private binary stream (PDF/image) without persisting across sessions. */
export async function apiFetchBlob(
  path: string,
  options: {
    signal?: AbortSignal | undefined;
    timeoutMs?: number | undefined;
    fetchImpl?: typeof fetch | undefined;
  } = {},
): Promise<{ blob: Blob; contentType: string }> {
  const response = await executeRawFetch(
    buildApiUrl(path),
    { method: 'GET', credentials: 'include', headers: {} },
    options.fetchImpl ?? fetch,
    options.signal,
    options.timeoutMs ?? 30_000,
  );
  if (!response.ok) {
    await parseApiResponse<never>(response);
  }
  const blob = await response.blob();
  return { blob, contentType: response.headers.get('content-type') ?? blob.type };
}

/** Executes a credentialed JSON request with timeout, cancellation, and safe in-flight GET dedupe. */
export async function apiRequest<T>(path: string, options: ApiRequestOptions<T> = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const url = buildApiUrl(path);
  const getRetryAttempts = method === 'GET' ? (options.retryAttempts ?? 0) : 0;

  if (method === 'GET' && options.dedupe !== false) {
    const key = `${url}|csrf=${activeCsrfToken ?? ''}|ctx=${options.dedupeContext ?? ''}|f=${getFetchImplId(fetchFn)}`;
    return tracker.run<T>(
      key,
      options.signal,
      () => new ApiClientError(0, 'ABORTED', 'Request cancelled'),
      (sharedSignal) =>
        executeRawRequest<T>(url, { method: 'GET', credentials: 'include', headers: {} }, fetchFn, {
          signal: sharedSignal,
          timeoutMs,
          retryAttempts: getRetryAttempts,
          responseSchema: options.responseSchema,
        }),
    );
  }

  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (activeCsrfToken) headers[SESSION_POLICY.csrfHeaderName] = activeCsrfToken;
  const requestInit: RequestInit = { method, credentials: 'include', headers };
  if (options.body !== undefined) requestInit.body = JSON.stringify(options.body);
  return executeRawRequest<T>(url, requestInit, fetchFn, {
    signal: options.signal,
    timeoutMs,
    retryAttempts: getRetryAttempts,
    responseSchema: options.responseSchema,
  });
}

/** Fetches a same-origin static text asset within the calling worker task’s deadline. */
export async function fetchSameOriginText(path: string, signal?: AbortSignal): Promise<string> {
  const response = await executeRawFetch(path, { method: 'GET', headers: {} }, fetch, signal, 0);
  if (!response.ok)
    throw new ApiClientError(response.status, 'SERVICE_UNAVAILABLE', 'Asset unavailable');
  return response.text();
}

/** Replaces :param segments inside shared route templates with URL-encoded identifiers. */
export function interpolateRoutePath(template: string, params: Record<string, string>): string {
  let resolved = template;
  for (const [key, value] of Object.entries(params)) {
    resolved = resolved.replace(`:${key}`, encodeURIComponent(value));
  }
  return resolved;
}
