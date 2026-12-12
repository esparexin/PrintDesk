import { describe, expect, it } from 'vitest';
import { AUTH_ROUTES, SESSION_POLICY, type AuthSessionResponse } from '@printdesk/contracts';
import { createTestHarness, signInTestUser } from './authHarness.js';
import { invokeApp } from './httpHelper.js';

describe('phase 03 otp authentication, csrf, and session lifecycle', () => {
  it('enforces OTP resend cooldown, attempt limit, expiry, single-use, and concurrency', async () => {
    const { app, sentOtps, loggedErrors, advanceMs } = createTestHarness();

    expect(
      (
        await invokeApp(app, 'POST', AUTH_ROUTES.requestOtp, {
          body: { email: 'owner@printdesk.test' },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await invokeApp(app, 'POST', AUTH_ROUTES.requestOtp, {
          body: { email: 'owner@printdesk.test' },
        })
      ).status,
    ).toBe(429);

    advanceMs(61_000);
    expect(
      (
        await invokeApp(app, 'POST', AUTH_ROUTES.requestOtp, {
          body: { email: 'owner@printdesk.test' },
        })
      ).status,
    ).toBe(200);
    const latestCode = sentOtps[sentOtps.length - 1]?.code ?? '';

    for (let i = 0; i < 5; i += 1) {
      const bad = await invokeApp(app, 'POST', AUTH_ROUTES.verifyOtp, {
        body: { email: 'owner@printdesk.test', code: '000000' },
      });
      expect(bad.status).toBe(401);
    }
    const locked = await invokeApp(app, 'POST', AUTH_ROUTES.verifyOtp, {
      body: { email: 'owner@printdesk.test', code: latestCode },
    });
    expect(locked.status).toBe(429);

    advanceMs(61_000);
    await invokeApp(app, 'POST', AUTH_ROUTES.requestOtp, {
      body: { email: 'owner@printdesk.test' },
    });
    const freshCode = sentOtps[sentOtps.length - 1]?.code ?? '';

    const [first, second] = await Promise.all([
      invokeApp(app, 'POST', AUTH_ROUTES.verifyOtp, {
        body: { email: 'owner@printdesk.test', code: freshCode },
      }),
      invokeApp(app, 'POST', AUTH_ROUTES.verifyOtp, {
        body: { email: 'owner@printdesk.test', code: freshCode },
      }),
    ]);
    expect([first.status, second.status].sort()).toEqual([200, 401]);

    advanceMs(61_000);
    await invokeApp(app, 'POST', AUTH_ROUTES.requestOtp, {
      body: { email: 'expired@printdesk.test' },
    });
    const expiredCode = sentOtps[sentOtps.length - 1]?.code ?? '';
    advanceMs(11 * 60_000);
    expect(
      (
        await invokeApp(app, 'POST', AUTH_ROUTES.verifyOtp, {
          body: { email: 'expired@printdesk.test', code: expiredCode },
        })
      ).status,
    ).toBe(401);
    expect(loggedErrors).toEqual([]);
  });

  it('enforces CSRF protection, session expiry, revocation, and deployment cookie flags', async () => {
    const { app, sentOtps, loggedErrors, advanceMs } = createTestHarness({
      cookieSecure: true,
      cookieSameSite: 'none',
    });

    const auth = await signInTestUser(app, sentOtps, 'admin@printdesk.test');
    expect(auth.rawSetCookie).toContain('HttpOnly');
    expect(auth.rawSetCookie).toContain('Secure');
    expect(auth.rawSetCookie).toContain('SameSite=None');

    const noCsrf = await invokeApp(app, 'POST', '/api/v1/shops', {
      headers: { cookie: auth.cookie },
      body: { name: 'City Print' },
    });
    expect(noCsrf.status).toBe(403);

    const logoutRes = await invokeApp(app, 'POST', AUTH_ROUTES.logout, {
      headers: { cookie: auth.cookie, [SESSION_POLICY.csrfHeaderName]: auth.csrfToken },
      body: {},
    });
    expect(logoutRes.status).toBe(200);

    const afterLogout = await invokeApp(app, 'GET', AUTH_ROUTES.me, {
      headers: { cookie: auth.cookie },
    });
    expect(afterLogout.json<AuthSessionResponse>().authenticated).toBe(false);

    const auth2 = await signInTestUser(app, sentOtps, 'admin@printdesk.test');
    expect(auth2.session.user?.id).toBe(auth.session.user?.id);
    advanceMs(8 * 86_400_000);
    const expiredMe = await invokeApp(app, 'GET', AUTH_ROUTES.me, {
      headers: { cookie: auth2.cookie },
    });
    expect(expiredMe.json<AuthSessionResponse>().authenticated).toBe(false);
    expect(loggedErrors).toEqual([]);
  });
});
