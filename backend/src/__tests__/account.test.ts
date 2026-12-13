import { describe, expect, it } from 'vitest';
import {
  AUTH_ROUTES,
  type AuthSessionResponse,
  type AuthUserDto,
  type RequestEmailChangeResponse,
  type RevokeSessionsResponse,
  type SessionListResponse,
} from '@printdesk/contracts';
import { createTestHarness, signInTestUser } from './authHarness.js';
import { invokeApp } from './httpHelper.js';

describe('account profile, dual-OTP email change, and multi-device sessions', () => {
  it('updates and validates the authenticated user display name', async () => {
    const harness = createTestHarness();
    const session = await signInTestUser(harness.app, harness.sentOtps, 'owner@example.com');
    const headers = { cookie: session.cookie, 'x-csrf-token': session.csrfToken };

    const badEmpty = await invokeApp(harness.app, 'PATCH', AUTH_ROUTES.profile, {
      headers,
      body: { name: '   ' },
    });
    expect(badEmpty.status).toBe(400);

    const badNull = await invokeApp(harness.app, 'PATCH', AUTH_ROUTES.profile, {
      headers,
      body: { name: null },
    });
    expect(badNull.status).toBe(400);

    const badLong = await invokeApp(harness.app, 'PATCH', AUTH_ROUTES.profile, {
      headers,
      body: { name: 'A'.repeat(81) },
    });
    expect(badLong.status).toBe(400);

    const updated = await invokeApp(harness.app, 'PATCH', AUTH_ROUTES.profile, {
      headers,
      body: { name: '  Ravi Kumar  ' },
    });
    expect(updated.status).toBe(200);
    expect(updated.json<AuthUserDto>()).toEqual({
      id: session.session.user?.id,
      email: 'owner@example.com',
      name: 'Ravi Kumar',
    });

    const me = await invokeApp(harness.app, 'GET', AUTH_ROUTES.me, {
      headers: { cookie: session.cookie },
    });
    expect(me.status).toBe(200);
    expect(me.json<AuthSessionResponse>().user?.name).toBe('Ravi Kumar');
  });

  it('requires dual-email OTP verification, enforces cooldowns/conflicts, and rotates sessions', async () => {
    const harness = createTestHarness();
    await signInTestUser(harness.app, harness.sentOtps, 'taken@example.com');
    const firstSession = await signInTestUser(harness.app, harness.sentOtps, 'old@example.com');
    const secondSession = await signInTestUser(harness.app, harness.sentOtps, 'old@example.com');
    const headers = { cookie: firstSession.cookie, 'x-csrf-token': firstSession.csrfToken };

    const missingCsrf = await invokeApp(harness.app, 'POST', AUTH_ROUTES.requestEmailChange, {
      headers: { cookie: firstSession.cookie },
      body: { newEmail: 'new@example.com' },
    });
    expect(missingCsrf.status).toBe(403);

    const conflict = await invokeApp(harness.app, 'POST', AUTH_ROUTES.requestEmailChange, {
      headers,
      body: { newEmail: 'taken@example.com' },
    });
    expect(conflict.status).toBe(409);

    const sameEmail = await invokeApp(harness.app, 'POST', AUTH_ROUTES.requestEmailChange, {
      headers,
      body: { newEmail: 'old@example.com' },
    });
    expect(sameEmail.status).toBe(409);

    const sentStart = harness.sentOtps.length;
    const reqRes = await invokeApp(harness.app, 'POST', AUTH_ROUTES.requestEmailChange, {
      headers,
      body: { newEmail: 'New@example.com' },
    });
    expect(reqRes.status).toBe(200);
    expect(reqRes.json<RequestEmailChangeResponse>()).toMatchObject({
      accepted: true,
      newEmail: 'new@example.com',
    });

    const cooldownRes = await invokeApp(harness.app, 'POST', AUTH_ROUTES.requestEmailChange, {
      headers,
      body: { newEmail: 'new@example.com' },
    });
    expect(cooldownRes.status).toBe(429);

    const dispatched = harness.sentOtps.slice(sentStart);
    const currentCode = dispatched.find((item) => item.email === 'old@example.com')?.code ?? '';
    const newCode = dispatched.find((item) => item.email === 'new@example.com')?.code ?? '';
    expect(currentCode).toMatch(/^\d{6}$/);
    expect(newCode).toMatch(/^\d{6}$/);

    const wrongCode = await invokeApp(harness.app, 'POST', AUTH_ROUTES.confirmEmailChange, {
      headers,
      body: {
        newEmail: 'new@example.com',
        currentEmailCode: '000000',
        newEmailCode: newCode,
      },
    });
    expect(wrongCode.status).toBe(401);

    const confirmRes = await invokeApp(harness.app, 'POST', AUTH_ROUTES.confirmEmailChange, {
      headers,
      body: {
        newEmail: 'new@example.com',
        currentEmailCode: currentCode,
        newEmailCode: newCode,
      },
    });
    expect(confirmRes.status).toBe(200);
    const rotated = confirmRes.json<AuthSessionResponse>();
    expect(rotated.authenticated).toBe(true);
    expect(rotated.user?.email).toBe('new@example.com');
    const rotatedCookie = confirmRes.setCookieHeader.split(';')[0] ?? '';
    expect(rotatedCookie).toContain('printdesk_session=');
    expect(rotatedCookie).not.toBe(firstSession.cookie);

    const replayRes = await invokeApp(harness.app, 'POST', AUTH_ROUTES.confirmEmailChange, {
      headers: { cookie: rotatedCookie, 'x-csrf-token': rotated.csrfToken ?? '' },
      body: {
        newEmail: 'new@example.com',
        currentEmailCode: currentCode,
        newEmailCode: newCode,
      },
    });
    expect(replayRes.status).toBe(401);

    const oldSessionCheck = await invokeApp(harness.app, 'GET', AUTH_ROUTES.me, {
      headers: { cookie: secondSession.cookie },
    });
    expect(oldSessionCheck.json<AuthSessionResponse>().authenticated).toBe(false);

    const rotatedSessionCheck = await invokeApp(harness.app, 'GET', AUTH_ROUTES.me, {
      headers: { cookie: rotatedCookie },
    });
    expect(rotatedSessionCheck.json<AuthSessionResponse>().user?.email).toBe('new@example.com');
  });

  it('rejects expired email change codes after expiry', async () => {
    const harness = createTestHarness();
    const session = await signInTestUser(harness.app, harness.sentOtps, 'exp@example.com');
    const headers = { cookie: session.cookie, 'x-csrf-token': session.csrfToken };

    const sentStart = harness.sentOtps.length;
    await invokeApp(harness.app, 'POST', AUTH_ROUTES.requestEmailChange, {
      headers,
      body: { newEmail: 'later@example.com' },
    });
    const dispatched = harness.sentOtps.slice(sentStart);
    const currentCode = dispatched.find((item) => item.email === 'exp@example.com')?.code ?? '';
    const newCode = dispatched.find((item) => item.email === 'later@example.com')?.code ?? '';

    harness.advanceMs(11 * 60_000);
    const expired = await invokeApp(harness.app, 'POST', AUTH_ROUTES.confirmEmailChange, {
      headers,
      body: {
        newEmail: 'later@example.com',
        currentEmailCode: currentCode,
        newEmailCode: newCode,
      },
    });
    expect(expired.status).toBe(401);
  });

  it('lists active sessions and supports revoking one or all other devices', async () => {
    const harness = createTestHarness();
    const s1 = await signInTestUser(harness.app, harness.sentOtps, 'multi@example.com');
    harness.advanceMs(1000);
    const s2 = await signInTestUser(harness.app, harness.sentOtps, 'multi@example.com');
    harness.advanceMs(1000);
    const s3 = await signInTestUser(harness.app, harness.sentOtps, 'multi@example.com');

    const listRes = await invokeApp(harness.app, 'GET', AUTH_ROUTES.sessions, {
      headers: { cookie: s1.cookie },
    });
    expect(listRes.status).toBe(200);
    const list = listRes.json<SessionListResponse>();
    expect(list.items).toHaveLength(3);
    const current = list.items.find((item) => item.isCurrent);
    const others = list.items.filter((item) => !item.isCurrent);
    expect(current).toBeDefined();
    expect(others).toHaveLength(2);

    const revokeSelf = await invokeApp(
      harness.app,
      'DELETE',
      AUTH_ROUTES.sessionById.replace(':sessionId', current?.id ?? ''),
      { headers: { cookie: s1.cookie, 'x-csrf-token': s1.csrfToken } },
    );
    expect(revokeSelf.status).toBe(409);

    const revokeOne = await invokeApp(
      harness.app,
      'DELETE',
      AUTH_ROUTES.sessionById.replace(':sessionId', others[0]?.id ?? ''),
      { headers: { cookie: s1.cookie, 'x-csrf-token': s1.csrfToken } },
    );
    expect(revokeOne.status).toBe(200);
    expect(revokeOne.json<RevokeSessionsResponse>()).toEqual({ ok: true, revokedCount: 1 });

    const s2Check = await invokeApp(harness.app, 'GET', AUTH_ROUTES.me, {
      headers: { cookie: s2.cookie },
    });
    const s3Check = await invokeApp(harness.app, 'GET', AUTH_ROUTES.me, {
      headers: { cookie: s3.cookie },
    });
    // listActiveSessionsForUser orders newest first, so others[0] is s3
    expect(s3Check.json<AuthSessionResponse>().authenticated).toBe(false);
    expect(s2Check.json<AuthSessionResponse>().authenticated).toBe(true);

    const revokeOthers = await invokeApp(harness.app, 'POST', AUTH_ROUTES.revokeOtherSessions, {
      headers: { cookie: s1.cookie, 'x-csrf-token': s1.csrfToken },
      body: {},
    });
    expect(revokeOthers.status).toBe(200);
    expect(revokeOthers.json<RevokeSessionsResponse>()).toEqual({ ok: true, revokedCount: 1 });

    const s2After = await invokeApp(harness.app, 'GET', AUTH_ROUTES.me, {
      headers: { cookie: s2.cookie },
    });
    expect(s2After.json<AuthSessionResponse>().authenticated).toBe(false);
  });
});
