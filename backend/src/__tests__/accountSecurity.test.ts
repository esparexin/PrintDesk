import { describe, expect, it } from 'vitest';
import { AUTH_ROUTES, type SessionListResponse } from '@printdesk/contracts';
import { createAccountService } from '../services/account.service.js';
import { createTestHarness, signInTestUser } from './authHarness.js';
import { invokeApp } from './httpHelper.js';
import { createInMemoryAuthStore } from './inMemoryAuthRepo.js';
import { createInMemoryShopRepo } from './inMemoryShopRepo.js';

describe('account security boundaries, headers, and lockout guarantees', () => {
  it('enforces unauthenticated rejection, no-store headers, and cross-user session isolation', async () => {
    const harness = createTestHarness();

    for (const [method, url] of [
      ['PATCH', AUTH_ROUTES.profile],
      ['POST', AUTH_ROUTES.requestEmailChange],
      ['POST', AUTH_ROUTES.confirmEmailChange],
      ['GET', AUTH_ROUTES.sessions],
      ['DELETE', AUTH_ROUTES.sessionById.replace(':sessionId', 'sess_1')],
      ['POST', AUTH_ROUTES.revokeOtherSessions],
    ] as const) {
      const unauth = await invokeApp(harness.app, method, url, { body: {} });
      expect(unauth.status).toBe(401);
    }

    const userA = await signInTestUser(harness.app, harness.sentOtps, 'alpha@example.com');
    const userB = await signInTestUser(harness.app, harness.sentOtps, 'beta@example.com');

    const meRes = await invokeApp(harness.app, 'GET', AUTH_ROUTES.me, {
      headers: { cookie: userA.cookie },
    });
    expect(meRes.headers['cache-control']).toContain('no-store');
    expect(meRes.headers['x-robots-tag']).toContain('noindex');

    const listB = await invokeApp(harness.app, 'GET', AUTH_ROUTES.sessions, {
      headers: { cookie: userB.cookie },
    });
    expect(listB.status).toBe(200);
    expect(listB.headers['cache-control']).toContain('no-store');
    const bSessionId = listB.json<SessionListResponse>().items[0]?.id ?? '';
    expect(bSessionId).toBeTruthy();

    const crossRevoke = await invokeApp(
      harness.app,
      'DELETE',
      AUTH_ROUTES.sessionById.replace(':sessionId', bSessionId),
      { headers: { cookie: userA.cookie, 'x-csrf-token': userA.csrfToken } },
    );
    expect(crossRevoke.status).toBe(404);
  });

  it('rejects swapped dual OTP codes and locks verification after max attempts', async () => {
    const harness = createTestHarness();
    const session = await signInTestUser(harness.app, harness.sentOtps, 'lock@example.com');
    const headers = { cookie: session.cookie, 'x-csrf-token': session.csrfToken };

    const start = harness.sentOtps.length;
    const reqRes = await invokeApp(harness.app, 'POST', AUTH_ROUTES.requestEmailChange, {
      headers,
      body: { newEmail: 'nextlock@example.com' },
    });
    expect(reqRes.status).toBe(200);

    const sent = harness.sentOtps.slice(start);
    const curCode = sent.find((i) => i.email === 'lock@example.com')?.code ?? '';
    const newCode = sent.find((i) => i.email === 'nextlock@example.com')?.code ?? '';

    const swapped = await invokeApp(harness.app, 'POST', AUTH_ROUTES.confirmEmailChange, {
      headers,
      body: {
        newEmail: 'nextlock@example.com',
        currentEmailCode: newCode,
        newEmailCode: curCode,
      },
    });
    expect(swapped.status).toBe(401);

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const bad = await invokeApp(harness.app, 'POST', AUTH_ROUTES.confirmEmailChange, {
        headers,
        body: {
          newEmail: 'nextlock@example.com',
          currentEmailCode: '000000',
          newEmailCode: '000000',
        },
      });
      expect(bad.status).toBe(401);
    }

    const lockedOut = await invokeApp(harness.app, 'POST', AUTH_ROUTES.confirmEmailChange, {
      headers,
      body: {
        newEmail: 'nextlock@example.com',
        currentEmailCode: curCode,
        newEmailCode: newCode,
      },
    });
    expect(lockedOut.status).toBe(429);
  });

  it('recovers safely when failures are injected between consume, email update, revoke, and session issue', async () => {
    const setupStage = async () => {
      const store = createInMemoryAuthStore();
      const shopRepos = createInMemoryShopRepo(store);
      const otps: Array<{ email: string; code: string }> = [];
      const accountService = createAccountService({
        repos: store.authRepos,
        shopRepos,
        sendOtpEmail: async ({ email, code }) => {
          otps.push({ email, code });
        },
        config: {
          sessionSecret: 'test_secret_with_more_than_thirty_two_characters',
          sessionTtlDays: 7,
          otpExpiryMinutes: 10,
          otpMaxAttempts: 5,
          otpResendCooldownSeconds: 0,
          cookieSecure: false,
          cookieSameSite: 'lax',
        },
      });
      const user = await store.authRepos.findOrCreateUserByEmail('old@example.com');
      const session = await store.authRepos.createSession({
        userId: user.id,
        tokenHash: 'tok_1',
        csrfTokenHash: 'csrf_1',
        activeShopId: null,
        expiresAt: new Date(Date.now() + 86_400_000),
      });
      await accountService.requestEmailChange(user.id, { newEmail: 'new@example.com' });
      const curCode = otps.find((o) => o.email === 'old@example.com')?.code ?? '';
      const newCode = otps.find((o) => o.email === 'new@example.com')?.code ?? '';
      return { store, accountService, user, session, curCode, newCode };
    };

    // 1. Failure at OTP consumption: email, session, and challenge remain unconsumed
    const s1 = await setupStage();
    s1.store.authRepos.consumeEmailChangeAtomically = async () => {
      throw new Error('consume failed');
    };
    await expect(
      s1.accountService.confirmEmailChange(s1.session, {
        newEmail: 'new@example.com',
        currentEmailCode: s1.curCode,
        newEmailCode: s1.newCode,
      }),
    ).rejects.toThrow('consume failed');
    expect((await s1.store.authRepos.findUserById(s1.user.id))?.email).toBe('old@example.com');
    expect(s1.store.emailChanges[0]?.consumedAt).toBeNull();
    expect(s1.store.sessions.get(s1.session.id)?.revokedAt).toBeNull();

    // 2. Failure at email update: challenge stays consumed (single-use), email & session intact
    const s2 = await setupStage();
    s2.store.authRepos.updateUserEmail = async () => {
      throw new Error('email write failed');
    };
    await expect(
      s2.accountService.confirmEmailChange(s2.session, {
        newEmail: 'new@example.com',
        currentEmailCode: s2.curCode,
        newEmailCode: s2.newCode,
      }),
    ).rejects.toThrow('email write failed');
    expect((await s2.store.authRepos.findUserById(s2.user.id))?.email).toBe('old@example.com');
    expect(s2.store.emailChanges[0]?.consumedAt).not.toBeNull();
    expect(s2.store.sessions.get(s2.session.id)?.revokedAt).toBeNull();

    // 3. Failure at revokeAllSessionsForUser: compensating rollback restores original email
    const s3 = await setupStage();
    s3.store.authRepos.revokeAllSessionsForUser = async () => {
      throw new Error('revoke failed');
    };
    await expect(
      s3.accountService.confirmEmailChange(s3.session, {
        newEmail: 'new@example.com',
        currentEmailCode: s3.curCode,
        newEmailCode: s3.newCode,
      }),
    ).rejects.toThrow('revoke failed');
    expect((await s3.store.authRepos.findUserById(s3.user.id))?.email).toBe('old@example.com');
    expect(s3.store.emailChanges[0]?.consumedAt).not.toBeNull();

    // 4. Failure at new session creation: rollback restores original email & old sessions stay revoked
    const s4 = await setupStage();
    s4.store.authRepos.createSession = async () => {
      throw new Error('create session failed');
    };
    await expect(
      s4.accountService.confirmEmailChange(s4.session, {
        newEmail: 'new@example.com',
        currentEmailCode: s4.curCode,
        newEmailCode: s4.newCode,
      }),
    ).rejects.toThrow('create session failed');
    expect((await s4.store.authRepos.findUserById(s4.user.id))?.email).toBe('old@example.com');
    expect(s4.store.sessions.get(s4.session.id)?.revokedAt).not.toBeNull();
    expect(s4.store.sessions.size).toBe(1);
  });
});
