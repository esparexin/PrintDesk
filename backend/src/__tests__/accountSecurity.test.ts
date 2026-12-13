import { describe, expect, it } from 'vitest';
import { AUTH_ROUTES, type SessionListResponse } from '@printdesk/contracts';
import { createTestHarness, signInTestUser } from './authHarness.js';
import { invokeApp } from './httpHelper.js';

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
});
