import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTH_ROUTES, type AuthSessionResponse } from '@printdesk/contracts';
import { OtpAuthScreen } from '../components/auth/OtpAuthScreen';
import { AUTH_BACKGROUND_SESSION_POLICY, AUTH_REQUIRED_SESSION_POLICY } from '../lib/api/auth';
import { getClientCsrfToken } from '../lib/apiClient';
import {
  clearAuthSessionState,
  commitAuthSession,
  ensureAuthSession,
  getAuthSessionSnapshot,
  resetAuthSessionStoreForTests,
  revalidateAuthSessionIfStale,
} from '../lib/sessionStore';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

function makeSession(overrides: Partial<AuthSessionResponse> = {}): AuthSessionResponse {
  return {
    authenticated: true,
    user: { id: 'u_1', email: 'owner@printdesk.test', name: 'Owner' },
    activeShopId: 'shop_1',
    memberships: [
      {
        shopId: 'shop_1',
        shopSlug: 'sunrise',
        shopName: 'Sunrise',
        role: 'OWNER',
        shopActive: true,
      },
    ],
    csrfToken: 'csrf_new_123',
    ...overrides,
  };
}

function resetAuthEnv(stubUrl = false): void {
  resetAuthSessionStoreForTests();
  if (stubUrl) {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://api.printdesk.test');
    return;
  }
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
}

describe('P0 auth performance, scoped policies, and session recovery', () => {
  beforeEach(() => resetAuthEnv(true));
  afterEach(() => resetAuthEnv(false));

  it('renders login, register, and admin login forms immediately without blocking session-check loader', () => {
    const loginHtml = renderToStaticMarkup(
      createElement(OtpAuthScreen, {
        heading: 'Operator sign in',
        subtitle: 'Enter your work email.',
      }),
    );
    const registerHtml = renderToStaticMarkup(
      createElement(OtpAuthScreen, {
        heading: 'Register your print shop free',
        subtitle: 'Verify your work email.',
      }),
    );
    const adminHtml = renderToStaticMarkup(
      createElement(OtpAuthScreen, {
        heading: 'Platform Admin sign in',
        subtitle: 'Enter admin email.',
        requireSuperAdmin: true,
      }),
    );

    for (const html of [loginHtml, registerHtml, adminHtml]) {
      expect(html).not.toContain('Checking active session');
      expect(html).toContain('Work email');
      expect(html).toContain('Send verification code');
      expect(html).toContain('name="email"');
    }

    commitAuthSession(makeSession(), { broadcast: false });
    const nonAdminOnAdminLogin = renderToStaticMarkup(
      createElement(OtpAuthScreen, {
        heading: 'Platform Admin sign in',
        subtitle: 'Enter admin email.',
        requireSuperAdmin: true,
      }),
    );
    expect(nonAdminOnAdminLogin).toContain('Platform Admin access required');
    expect(nonAdminOnAdminLogin).toContain('Sign out to switch account');
  });

  it('uses zero retries for background checks and upgrades to required policy for protected checks', async () => {
    expect(AUTH_BACKGROUND_SESSION_POLICY).toEqual({ timeoutMs: 8_000, retryAttempts: 0 });
    expect(AUTH_REQUIRED_SESSION_POLICY).toEqual({ timeoutMs: 20_000, retryAttempts: 1 });

    const signals: AbortSignal[] = [];
    let releaseSecond!: (res: Response) => void;
    const fetchMock = vi.fn((_url: RequestInfo | URL, init?: RequestInit) => {
      if (init?.signal) signals.push(init.signal);
      if (signals.length === 1) {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          );
        });
      }
      return new Promise<Response>((resolve) => {
        releaseSecond = resolve;
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const bgPromise = ensureAuthSession({ background: true });
    const reqPromise = ensureAuthSession();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(false);

    releaseSecond(new Response(JSON.stringify(makeSession()), { status: 200 }));
    await Promise.all([bgPromise, reqPromise]);
    expect(getAuthSessionSnapshot().session?.authenticated).toBe(true);
    expect(getClientCsrfToken()).toBe('csrf_new_123');
  });

  it('does not retry background 502/503/504 responses but retries required checks once and recovers online', async () => {
    vi.useFakeTimers();

    for (const status of [502, 503, 504] as const) {
      resetAuthSessionStoreForTests();
      const bgFetch = vi.fn(async () => new Response('down', { status }));
      vi.stubGlobal('fetch', bgFetch);

      await ensureAuthSession({ background: true });
      expect(bgFetch).toHaveBeenCalledTimes(1);
      expect(getAuthSessionSnapshot().backendUnavailable).toBe(true);

      const recoverFetch = vi.fn(
        async () => new Response(JSON.stringify(makeSession()), { status: 200 }),
      );
      vi.stubGlobal('fetch', recoverFetch);
      revalidateAuthSessionIfStale(0);
      await vi.waitFor(() => expect(getAuthSessionSnapshot().session?.authenticated).toBe(true));
      expect(recoverFetch).toHaveBeenCalledTimes(1);
    }

    resetAuthSessionStoreForTests();
    let reqCalls = 0;
    const reqFetch = vi.fn(async () => {
      reqCalls += 1;
      if (reqCalls === 1) return new Response('starting', { status: 503 });
      return new Response(JSON.stringify(makeSession()), { status: 200 });
    });
    vi.stubGlobal('fetch', reqFetch);

    const pending = ensureAuthSession();
    await vi.runAllTimersAsync();
    await pending;
    expect(reqFetch).toHaveBeenCalledTimes(2);
    expect(getAuthSessionSnapshot().session?.authenticated).toBe(true);
  });

  it('prevents slow or stale background auth checks from overwriting newly committed or logged-out sessions', async () => {
    let resolveSlowMe!: (res: Response) => void;
    const fetchMock = vi.fn(
      (input: RequestInfo | URL) =>
        new Promise<Response>((resolve) => {
          if (String(input).includes(AUTH_ROUTES.me)) {
            resolveSlowMe = resolve;
          }
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const slowBg = ensureAuthSession({ background: true });
    const authed = makeSession({ csrfToken: 'csrf_otp_fresh' });
    commitAuthSession(authed, { broadcast: false });

    resolveSlowMe(
      new Response(
        JSON.stringify({
          authenticated: false,
          user: null,
          activeShopId: null,
          memberships: [],
          csrfToken: null,
        }),
        { status: 200 },
      ),
    );
    await slowBg;

    expect(getAuthSessionSnapshot().session?.authenticated).toBe(true);
    expect(getAuthSessionSnapshot().session?.user?.id).toBe('u_1');
    expect(getClientCsrfToken()).toBe('csrf_otp_fresh');

    const slowBeforeLogout = ensureAuthSession({ force: true, background: true });
    clearAuthSessionState('Logged out', { broadcast: false, errorKind: 'unauthorized' });
    resolveSlowMe(new Response(JSON.stringify(authed), { status: 200 }));
    await slowBeforeLogout;

    expect(getAuthSessionSnapshot().session?.authenticated).toBe(false);
    expect(getClientCsrfToken()).toBeNull();
  });

  it('shows calm retryable info notice on login during background outage instead of a blocking error alert', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('down', { status: 502 })),
    );
    await ensureAuthSession({ background: true });

    const html = renderToStaticMarkup(
      createElement(OtpAuthScreen, {
        heading: 'Operator sign in',
        subtitle: 'Enter your work email.',
      }),
    );
    expect(html).toContain('Account service may still be starting up.');
    expect(html).toContain('Retry');
    expect(html).toContain('role="status"');
    expect(html).not.toContain('role="alert"');
  });
});
