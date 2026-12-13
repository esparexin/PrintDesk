import { describe, expect, it } from 'vitest';
import { createAccountService } from '../services/account.service.js';
import { createInMemoryAuthStore } from './inMemoryAuthRepo.js';
import { createInMemoryShopRepo } from './inMemoryShopRepo.js';

async function setupEmailChangeStage() {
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
  const payload = { newEmail: 'new@example.com', currentEmailCode: curCode, newEmailCode: newCode };
  return { store, accountService, user, session, payload };
}

describe('email change concurrency, failure injection, rollback conflicts, and interruptions', () => {
  it('enforces single-use atomic consumption across concurrent confirmEmailChange calls', async () => {
    const { store, accountService, user, session, payload } = await setupEmailChangeStage();
    const results = await Promise.allSettled([
      accountService.confirmEmailChange(session, payload),
      accountService.confirmEmailChange(session, payload),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((await store.authRepos.findUserById(user.id))?.email).toBe('new@example.com');
    expect(store.sessions.get(session.id)?.revokedAt).not.toBeNull();
    expect(store.sessions.size).toBe(2);
  });

  it('keeps state fail-closed across step failures and process interruptions', async () => {
    // Failure before revoke: consume throws -> email & session intact, challenge unconsumed
    const s1 = await setupEmailChangeStage();
    s1.store.authRepos.consumeEmailChangeAtomically = async () => {
      throw new Error('consume failed');
    };
    await expect(s1.accountService.confirmEmailChange(s1.session, s1.payload)).rejects.toThrow(
      'consume failed',
    );
    expect((await s1.store.authRepos.findUserById(s1.user.id))?.email).toBe('old@example.com');
    expect(s1.store.emailChanges[0]?.consumedAt).toBeNull();
    expect(s1.store.sessions.get(s1.session.id)?.revokedAt).toBeNull();

    // Failure at revokeAllSessionsForUser: email unchanged, challenge consumed
    const s2 = await setupEmailChangeStage();
    s2.store.authRepos.revokeAllSessionsForUser = async () => {
      throw new Error('revoke failed');
    };
    await expect(s2.accountService.confirmEmailChange(s2.session, s2.payload)).rejects.toThrow(
      'revoke failed',
    );
    expect((await s2.store.authRepos.findUserById(s2.user.id))?.email).toBe('old@example.com');
    expect(s2.store.emailChanges[0]?.consumedAt).not.toBeNull();

    // Process interruption simulated between revokeAllSessionsForUser and updateUserEmail
    const s3 = await setupEmailChangeStage();
    s3.store.authRepos.updateUserEmail = async () => {
      throw new Error('SIGKILL_SIMULATED');
    };
    await expect(s3.accountService.confirmEmailChange(s3.session, s3.payload)).rejects.toThrow(
      'SIGKILL_SIMULATED',
    );
    expect((await s3.store.authRepos.findUserById(s3.user.id))?.email).toBe('old@example.com');
    expect(s3.store.sessions.get(s3.session.id)?.revokedAt).not.toBeNull();
    expect(s3.store.emailChanges[0]?.consumedAt).not.toBeNull();

    // Failure at new session creation: compensating rollback restores email; old sessions stay revoked
    const s4 = await setupEmailChangeStage();
    s4.store.authRepos.createSession = async () => {
      throw new Error('create session failed');
    };
    await expect(s4.accountService.confirmEmailChange(s4.session, s4.payload)).rejects.toThrow(
      'create session failed',
    );
    expect((await s4.store.authRepos.findUserById(s4.user.id))?.email).toBe('old@example.com');
    expect(s4.store.sessions.get(s4.session.id)?.revokedAt).not.toBeNull();
    expect(s4.store.sessions.size).toBe(1);
  });

  it('handles compensating rollback DB failure and original-email uniqueness conflict safely', async () => {
    // 1. Compensating rollback DB failure logs audit & preserves original session error without leaking old sessions
    const s1 = await setupEmailChangeStage();
    const origUpdate1 = s1.store.authRepos.updateUserEmail.bind(s1.store.authRepos);
    let updateCalls1 = 0;
    s1.store.authRepos.updateUserEmail = async (userId, email) => {
      updateCalls1 += 1;
      if (updateCalls1 === 1) return origUpdate1(userId, email);
      throw new Error('rollback db down');
    };
    s1.store.authRepos.createSession = async () => {
      throw new Error('session write failed');
    };
    await expect(s1.accountService.confirmEmailChange(s1.session, s1.payload)).rejects.toThrow(
      'session write failed',
    );
    expect((await s1.store.authRepos.findUserById(s1.user.id))?.email).toBe('new@example.com');
    expect(s1.store.sessions.get(s1.session.id)?.revokedAt).not.toBeNull();
    expect(s1.store.audits.some((a) => a.action === 'AUTH_EMAIL_CHANGE_ROLLBACK_FAILED')).toBe(
      true,
    );

    // 2. Original-email uniqueness conflict during compensating rollback (another user claimed old@example.com mid-flight)
    const s2 = await setupEmailChangeStage();
    const origUpdate2 = s2.store.authRepos.updateUserEmail.bind(s2.store.authRepos);
    let updateCalls2 = 0;
    s2.store.authRepos.updateUserEmail = async (userId, email) => {
      updateCalls2 += 1;
      const updated = await origUpdate2(userId, email);
      if (updateCalls2 === 1) {
        await s2.store.authRepos.findOrCreateUserByEmail('old@example.com');
      }
      return updated;
    };
    s2.store.authRepos.createSession = async () => {
      throw new Error('session issue aborted');
    };
    await expect(s2.accountService.confirmEmailChange(s2.session, s2.payload)).rejects.toThrow(
      'session issue aborted',
    );
    expect((await s2.store.authRepos.findUserById(s2.user.id))?.email).toBe('new@example.com');
    expect((await s2.store.authRepos.findUserByEmail('old@example.com'))?.id).not.toBe(s2.user.id);
    expect(s2.store.sessions.get(s2.session.id)?.revokedAt).not.toBeNull();
    expect(s2.store.audits.some((a) => a.action === 'AUTH_EMAIL_CHANGE_ROLLBACK_FAILED')).toBe(
      true,
    );
  });
});
