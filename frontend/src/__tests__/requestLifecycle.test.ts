import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTH_ROUTES,
  ORDER_ROUTES,
  type AuthSessionResponse,
  type ShopDetailDto,
} from '@printdesk/contracts';
import { HeaderAuthActions } from '../components/marketing/HeaderAuthActions';
import { MarketingHeaderActions } from '../components/marketing/MarketingHeaderActions';
import { MobileNavDrawer } from '../components/marketing/MobileNavDrawer';
import { getPublicShop, getShopDetail } from '../lib/api/shops';
import {
  ApiClientError,
  apiRequest,
  classifyApiErrorKind,
  getClientCsrfToken,
  isRequestAbortedError,
  setClientCsrfToken,
} from '../lib/apiClient';
import { getUnavailableSessionTitle } from '../lib/apiErrors';
import {
  clearAuthSessionState,
  commitAuthSession,
  ensureAuthSession,
  getAuthSessionSnapshot,
  resetAuthSessionStoreForTests,
  subscribeAuthSession,
  updateShopSummaryInSession,
} from '../lib/sessionStore';

const AUTH_SESSION: AuthSessionResponse = {
  authenticated: true,
  user: { id: 'u1', email: 'owner@printdesk.test', name: null },
  activeShopId: 'shop_1',
  memberships: [
    {
      shopId: 'shop_1',
      shopSlug: 'sunrise',
      shopName: 'Sunrise Print',
      role: 'OWNER',
      shopActive: true,
    },
  ],
  csrfToken: 'csrf_1',
};

describe('frontend centralized request lifecycle and session store', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://api.printdesk.test');
    resetAuthSessionStoreForTests();
  });

  afterEach(() => {
    resetAuthSessionStoreForTests();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('deduplicates concurrent safe GETs, isolates shops/auth contexts, and preserves sibling subscribers on cancel', async () => {
    let releaseShared!: () => void;
    const sharedGate = new Promise<void>((resolve) => {
      releaseShared = resolve;
    });
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/public/shops/demo')) {
        await sharedGate;
        return new Response(JSON.stringify({ name: 'Demo', slug: 'demo', isActive: true }), {
          status: 200,
        });
      }
      return new Response(
        JSON.stringify({
          id: url.slice(-6),
          name: 'Shop',
          slug: 'shop-slug',
          isActive: true,
          archivedAt: null,
          myRole: 'OWNER',
          members: [],
          createdAt: '2026-12-12T00:00:00.000Z',
        }),
        { status: 200 },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const c1 = new AbortController();
    const c2 = new AbortController();
    const p1 = getPublicShop('demo', { signal: c1.signal });
    const p2 = getPublicShop('demo', { signal: c2.signal });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    c1.abort();
    await expect(p1).rejects.toSatisfy(isRequestAbortedError);

    releaseShared();
    await expect(p2).resolves.toMatchObject({ slug: 'demo' });

    await Promise.all([getShopDetail('shop_a'), getShopDetail('shop_b')]);
    expect(fetchMock).toHaveBeenCalledTimes(3);

    setClientCsrfToken('csrf_next');
    await getShopDetail('shop_a');
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('releases failed GET dedupe entries, handles timeouts/sole aborts cleanly, and never merges mutations', async () => {
    let failNext = true;
    const abortedSignals: boolean[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/slow')) {
        return await new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            abortedSignals.push(Boolean(init.signal?.aborted));
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      }
      if (failNext) {
        failNext = false;
        return new Response(JSON.stringify({ code: 'INTERNAL_ERROR', message: 'Temporary' }), {
          status: 500,
        });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiRequest('/api/v1/public/shops/retry')).rejects.toBeInstanceOf(ApiClientError);
    await expect(apiRequest('/api/v1/public/shops/retry')).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await Promise.all([
      apiRequest('/api/v1/mutate', { method: 'POST', body: { a: 1 } }),
      apiRequest('/api/v1/mutate', { method: 'POST', body: { a: 1 } }),
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(4);

    const sole = new AbortController();
    const aborting = apiRequest('/api/v1/slow', { signal: sole.signal });
    sole.abort();
    await expect(aborting).rejects.toSatisfy(isRequestAbortedError);
    expect(abortedSignals).toEqual([true]);

    await expect(apiRequest('/api/v1/slow', { timeoutMs: 15 })).rejects.toMatchObject({
      code: 'TIMEOUT',
      statusCode: 0,
    });
  });

  it('shares a single auth/me check across subscribers, ignores stale responses after logout, and reuses mutation responses', async () => {
    let resolveDelayed!: (res: Response) => void;
    const delayedFetch = vi.fn(
      (_input: RequestInfo | URL) =>
        new Promise<Response>((r) => {
          resolveDelayed = r;
        }),
    );
    vi.stubGlobal('fetch', delayedFetch);

    const updates: number[] = [];
    const unsubscribe = subscribeAuthSession(() => updates.push(1));

    const [s1, s2] = [ensureAuthSession(), ensureAuthSession()];
    expect(delayedFetch).toHaveBeenCalledTimes(1);
    expect(String(delayedFetch.mock.calls[0]?.[0])).toContain(AUTH_ROUTES.me);

    resolveDelayed(new Response(JSON.stringify(AUTH_SESSION), { status: 200 }));
    await Promise.all([s1, s2]);
    expect(getAuthSessionSnapshot().session?.authenticated).toBe(true);
    expect(getClientCsrfToken()).toBe('csrf_1');

    // Subsequent calls reuse valid initialized session without extra network hits
    await ensureAuthSession();
    expect(delayedFetch).toHaveBeenCalledTimes(1);

    // Force refresh starts an in-flight GET /auth/me; logout before it settles must win permanently
    const stalePromise = ensureAuthSession({ force: true });
    expect(delayedFetch).toHaveBeenCalledTimes(2);

    clearAuthSessionState();
    resolveDelayed(new Response(JSON.stringify(AUTH_SESSION), { status: 200 }));
    await stalePromise;
    expect(getAuthSessionSnapshot().session?.authenticated).toBe(false);
    expect(getClientCsrfToken()).toBeNull();

    // Authoritative shop creation/update updates membership summary cleanly without /auth/me refetch
    commitAuthSession(AUTH_SESSION);
    const createdShop: ShopDetailDto = {
      id: 'shop_2',
      name: 'New Branch',
      slug: 'new-branch',
      isActive: true,
      archivedAt: null,
      myRole: 'OWNER',
      members: [],
      createdAt: '2026-12-12T00:00:00.000Z',
    };
    updateShopSummaryInSession(createdShop);
    expect(getAuthSessionSnapshot().session?.activeShopId).toBe('shop_2');
    expect(getAuthSessionSnapshot().session?.memberships).toHaveLength(2);
    expect(delayedFetch).toHaveBeenCalledTimes(2);
    expect(updates.length).toBeGreaterThan(0);
    unsubscribe();
  });

  it('renders marketing auth actions cleanly and never caches private tracking tokens sequentially', async () => {
    const html = (comp: typeof HeaderAuthActions | typeof MobileNavDrawer, auth: boolean) =>
      renderToStaticMarkup(createElement(comp, { authenticated: auth }));

    expect(html(HeaderAuthActions, false)).toContain('Login');
    expect(html(HeaderAuthActions, false)).toContain('Register Free');
    expect(html(HeaderAuthActions, true)).toContain('Open Dashboard');
    expect(html(MobileNavDrawer, false)).toContain('Open navigation menu');
    expect(html(MobileNavDrawer, false)).not.toContain('Register Free');
    const marketingFetchSpy = vi.fn();
    vi.stubGlobal('fetch', marketingFetchSpy);
    expect(renderToStaticMarkup(createElement(MarketingHeaderActions))).toContain('Login');
    commitAuthSession(AUTH_SESSION);
    expect(renderToStaticMarkup(createElement(MarketingHeaderActions))).toContain('Open Dashboard');
    expect(marketingFetchSpy).not.toHaveBeenCalled();

    let seq = 0;
    const path = ORDER_ROUTES.trackOrder.replace(':trackingToken', 'tok_secret_32_chars');
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      seq += 1;
      expect(String(input)).toContain(path);
      return new Response(JSON.stringify({ status: seq === 1 ? 'RECEIVED' : 'READY_FOR_PICKUP' }), {
        status: 200,
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const first = await apiRequest<{ status: string }>(path);
    const second = await apiRequest<{ status: string }>(path);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(first.status).toBe('RECEIVED');
    expect(second.status).toBe('READY_FOR_PICKUP');

    expect(classifyApiErrorKind(new ApiClientError(429, 'RATE_LIMITED', 'slow down'))).toBe(
      'rate_limited',
    );
    expect(getUnavailableSessionTitle('timeout')).toContain('timeout');
    expect(getUnavailableSessionTitle('rate_limited')).toContain('Too many requests');
  });
});
