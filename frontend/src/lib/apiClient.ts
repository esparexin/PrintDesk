import { SESSION_POLICY } from '@printdesk/contracts';
import {
  ApiClientError,
  classifyApiErrorKind,
  isRequestAbortedError,
  parseApiResponse,
  toUiErrorMessage,
  type UiErrorKind,
} from './apiErrors';
import { getPublicFrontendEnv } from './env';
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

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | undefined;
  body?: unknown;
  fetchImpl?: typeof fetch | undefined;
  signal?: AbortSignal | undefined;
  timeoutMs?: number | undefined;
  dedupe?: boolean | undefined;
  dedupeContext?: string | undefined;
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
  signal: AbortSignal | undefined,
  timeoutMs: number,
): Promise<T> {
  const response = await executeRawFetch(url, requestInit, fetchFn, signal, timeoutMs);
  return await parseApiResponse<T>(response);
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

/** Fetches a same-origin static text asset (e.g. self-hosted WASM loader) through centralized timeout/abort logic. */
export async function fetchSameOriginText(path: string, signal?: AbortSignal): Promise<string> {
  const response = await executeRawFetch(
    path,
    { method: 'GET', headers: {} },
    fetch,
    signal,
    30_000,
  );
  if (!response.ok)
    throw new ApiClientError(response.status, 'SERVICE_UNAVAILABLE', 'Asset unavailable');
  return response.text();
}

/** Restricts Web Worker fetch calls to same-origin/blob assets so third-party ML telemetry is blocked. */
export function installWorkerSameOriginGuard(): void {
  if (typeof self === 'undefined' || typeof self.fetch !== 'function' || !self.location) return;
  const baseFetch = self.fetch.bind(self);
  const originPrefix = self.location.origin;
  self.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl =
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const isHttp = rawUrl.startsWith('http://') || rawUrl.startsWith('https://');
    if (isHttp && !rawUrl.startsWith(originPrefix)) {
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    return baseFetch(input, init);
  };
}

/** Replaces :param segments inside shared route templates with URL-encoded identifiers. */
export function interpolateRoutePath(template: string, params: Record<string, string>): string {
  let resolved = template;
  for (const [key, value] of Object.entries(params)) {
    resolved = resolved.replace(`:${key}`, encodeURIComponent(value));
  }
  return resolved;
}
