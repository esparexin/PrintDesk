import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTH_ROUTES, type AuthSessionResponse } from '@printdesk/contracts';
import { ErrorStatePanel } from '../components/ui/ErrorStatePanel';
import { RouteErrorFallback } from '../components/ui/RouteErrorFallback';
import { ApiClientError, apiRequest } from '../lib/apiClient';
import { isRetryableTransientError, resolveHttpErrorPresentation } from '../lib/apiErrors';
import { attachAuthSyncListeners, broadcastAuthSyncEvent } from '../lib/authSync';
import {
  dismissNetworkReconnected,
  getNetworkStatusSnapshot,
  reportOfflineFromRequest,
  reportOnlineFromRequest,
  resetNetworkStoreForTests,
} from '../lib/networkStore';
import {
  AUTH_REVALIDATE_COOLDOWN_MS,
  SESSION_EXPIRED_MESSAGE,
  commitAuthSession,
  ensureAuthSession,
  getAuthSessionSnapshot,
  resetAuthSessionStoreForTests,
  resolveAuthOrUiError,
  revalidateAuthSessionIfStale,
} from '../lib/sessionStore';

function makeSyncSession(): AuthSessionResponse {
  return {
    authenticated: true,
    user: { id: 'u_sync', email: 'sync@printdesk.test', name: null },
    activeShopId: 'shop_sync',
    memberships: [],
    csrfToken: 'csrf_sync',
  };
}

describe('HTTP recovery presentation, bounded retries, offline store, and auth sync', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://api.printdesk.test');
    resetAuthSessionStoreForTests();
    resetNetworkStoreForTests();
  });

  afterEach(() => {
    resetAuthSessionStoreForTests();
    resetNetworkStoreForTests();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('maps all contract HTTP statuses and renders sanitized RouteErrorFallback recovery panels', () => {
    for (const [status, code, expectAuth] of [
      [400, 'VALIDATION_ERROR', false],
      [401, 'UNAUTHORIZED', true],
      [403, 'FORBIDDEN', false],
      [404, 'NOT_FOUND', false],
      [405, 'METHOD_NOT_ALLOWED', false],
      [409, 'CONFLICT', false],
      [410, 'EXPIRED', false],
      [413, 'PAYLOAD_TOO_LARGE', false],
      [422, 'UNPROCESSABLE_ENTITY', false],
      [429, 'RATE_LIMITED', false],
      [500, 'INTERNAL_ERROR', false],
      [502, 'BAD_GATEWAY', false],
      [503, 'SERVICE_UNAVAILABLE', false],
      [504, 'GATEWAY_TIMEOUT', false],
    ] as const) {
      const pres = resolveHttpErrorPresentation(new ApiClientError(status, code, `msg-${status}`));
      expect(pres.statusCode).toBe(status);
      expect(pres.requiresAuth).toBe(expectAuth);
    }

    const rateHtml = renderToStaticMarkup(
      createElement(ErrorStatePanel, {
        title: 'Fallback',
        message: 'Fallback',
        error: new ApiClientError(429, 'RATE_LIMITED', 'Rate limited.', {
          retryAfterSeconds: 9,
          requestId: 'req-429',
        }),
        onRetry: () => undefined,
      }),
    );
    expect(rateHtml).toContain('HTTP 429');
    expect(rateHtml).toContain('Suggested wait before retrying: 9s.');
    expect(rateHtml).toContain('req-429');

    const unauthHtml = renderToStaticMarkup(
      createElement(ErrorStatePanel, {
        title: 'Auth required',
        message: 'Sign in required',
        error: new ApiClientError(401, 'UNAUTHORIZED', 'Expired session'),
        loginHref: '/admin/login',
      }),
    );
    expect(unauthHtml).toContain('Sign in again');
    expect(unauthHtml).toContain('href="/admin/login"');

    const runtimeErr = Object.assign(new Error('mongodb://secret-host/internal'), {
      digest: 'dig_123',
    });
    const fallbackHtml = renderToStaticMarkup(
      createElement(RouteErrorFallback, {
        error: runtimeErr,
        reset: () => undefined,
        shell: 'workspace',
      }),
    );
    expect(fallbackHtml).not.toContain('mongodb://secret-host');
    expect(fallbackHtml).toContain('dig_123');
    expect(fallbackHtml).toContain('Try again');
    expect(fallbackHtml).toContain('Retrying automatically in 30s');
    expect(unauthHtml).not.toContain('Retrying automatically in 30s');
  });

  it('retries only eligible transient GET failures up to bounded limit and supports abort', async () => {
    expect(isRetryableTransientError(new ApiClientError(503, 'SERVICE_UNAVAILABLE', 'busy'))).toBe(
      true,
    );
    expect(isRetryableTransientError(new ApiClientError(400, 'VALIDATION_ERROR', 'bad'))).toBe(
      false,
    );
    expect(isRetryableTransientError(new ApiClientError(500, 'INTERNAL_ERROR', 'boom'))).toBe(
      false,
    );

    let attempt = 0;
    const fetchRecover = vi.fn(async () => {
      attempt += 1;
      if (attempt === 1) {
        return new Response(JSON.stringify({ code: 'SERVICE_UNAVAILABLE', message: 'starting' }), {
          status: 503,
        });
      }
      return new Response(JSON.stringify({ recovered: true }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchRecover);
    await expect(
      apiRequest<{ recovered: boolean }>('/api/v1/public/shops/demo', { retryAttempts: 1 }),
    ).resolves.toEqual({ recovered: true });
    expect(fetchRecover).toHaveBeenCalledTimes(2);

    const fetchPost = vi.fn(
      async () =>
        new Response(JSON.stringify({ code: 'SERVICE_UNAVAILABLE', message: 'down' }), {
          status: 503,
        }),
    );
    vi.stubGlobal('fetch', fetchPost);
    await expect(
      apiRequest('/api/v1/public/shops/demo', { method: 'POST', body: {}, retryAttempts: 2 }),
    ).rejects.toMatchObject({ statusCode: 503 });
    expect(fetchPost).toHaveBeenCalledTimes(1);

    const ctrl = new AbortController();
    const fetchAbort = vi.fn(
      async () =>
        new Response(JSON.stringify({ code: 'BAD_GATEWAY', message: 'restarting' }), {
          status: 502,
          headers: { 'retry-after': '2' },
        }),
    );
    vi.stubGlobal('fetch', fetchAbort);
    const pending = apiRequest('/api/v1/public/shops/abort-retry', {
      signal: ctrl.signal,
      retryAttempts: 1,
    });
    await new Promise((r) => setTimeout(r, 20));
    ctrl.abort();
    await expect(pending).rejects.toMatchObject({ code: 'ABORTED' });
  });

  it('tracks offline/reconnected transitions, session expiry, and 403 revalidation', async () => {
    vi.useFakeTimers();
    reportOfflineFromRequest();
    expect(getNetworkStatusSnapshot()).toEqual({ online: false, reconnected: false });
    reportOnlineFromRequest();
    expect(getNetworkStatusSnapshot()).toEqual({ online: true, reconnected: true });
    dismissNetworkReconnected();
    expect(getNetworkStatusSnapshot()).toEqual({ online: true, reconnected: false });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ...makeSyncSession(),
            authenticated: false,
            user: null,
            csrfToken: null,
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify(makeSyncSession()), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    commitAuthSession(makeSyncSession(), { broadcast: false });
    await ensureAuthSession({ force: true });
    expect(getAuthSessionSnapshot().session?.authenticated).toBe(false);
    expect(getAuthSessionSnapshot().error).toBe(SESSION_EXPIRED_MESSAGE);

    commitAuthSession(makeSyncSession(), { broadcast: false });
    vi.setSystemTime(Date.now() + AUTH_REVALIDATE_COOLDOWN_MS + 1000);
    revalidateAuthSessionIfStale();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    expect(
      resolveAuthOrUiError(new ApiClientError(401, 'UNAUTHORIZED', 'Expired'), 'Err'),
    ).toBeNull();
    expect(getAuthSessionSnapshot().error).toBe('Expired');

    const seen: string[] = [];
    const addedEvents: string[] = [];
    vi.stubGlobal('window', {
      addEventListener: (event: string) => addedEvents.push(event),
      removeEventListener: vi.fn(),
    });
    const detach = attachAuthSyncListeners({
      onRemoteEvent: (kind) => seen.push(kind),
      onFocusOrVisible: () => undefined,
      onOnline: () => undefined,
    });
    broadcastAuthSyncEvent('SIGNED_OUT');
    expect(addedEvents).toEqual(['online']);
    expect(AUTH_ROUTES.me).toBe('/api/v1/auth/me');
    detach();

    // Preserves active authenticated session and CSRF token when background revalidation hits 502
    commitAuthSession(makeSyncSession(), { broadcast: false });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('down', { status: 502 })),
    );
    vi.setSystemTime(Date.now() + AUTH_REVALIDATE_COOLDOWN_MS + 1000);
    revalidateAuthSessionIfStale(undefined, { background: true });
    await vi.waitFor(() => expect(getAuthSessionSnapshot().backendUnavailable).toBe(true));
    expect(getAuthSessionSnapshot().session?.authenticated).toBe(true);
    expect(getAuthSessionSnapshot().error).toBeNull();
  });
});
