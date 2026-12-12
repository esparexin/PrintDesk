import { expect } from 'vitest';
import { AUTH_ROUTES, type AuthSessionResponse } from '@printdesk/contracts';
import { createApp } from '../app.js';
import { createAuthService, createShopService } from '../services/index.js';
import { invokeApp } from './httpHelper.js';
import { createInMemoryAuthStore } from './inMemoryAuthRepo.js';
import { createInMemoryShopRepo } from './inMemoryShopRepo.js';

export function createHarnessAuthService(input: {
  repos: ReturnType<typeof createInMemoryAuthStore>['authRepos'];
  shopRepos: ReturnType<typeof createInMemoryShopRepo>;
  sentOtps: Array<{ email: string; code: string }>;
  getNowMs: () => number;
  cookieOverrides?: {
    cookieSecure: boolean;
    cookieSameSite: 'lax' | 'strict' | 'none';
  };
}) {
  return createAuthService({
    repos: input.repos,
    shopRepos: input.shopRepos,
    sendOtpEmail: async ({ email, code }) => {
      input.sentOtps.push({ email, code });
    },
    config: {
      sessionSecret: 'test_secret_with_more_than_thirty_two_characters',
      sessionTtlDays: 7,
      otpExpiryMinutes: 10,
      otpMaxAttempts: 5,
      otpResendCooldownSeconds: 60,
      cookieSecure: input.cookieOverrides?.cookieSecure ?? false,
      cookieSameSite: input.cookieOverrides?.cookieSameSite ?? 'lax',
    },
    now: () => new Date(input.getNowMs()),
  });
}

export function createTestHarness(cookieOverrides?: {
  cookieSecure: boolean;
  cookieSameSite: 'lax' | 'strict' | 'none';
}) {
  const store = createInMemoryAuthStore();
  const shopRepos = createInMemoryShopRepo(store);
  const sentOtps: Array<{ email: string; code: string }> = [];
  const loggedErrors: unknown[] = [];
  let nowMs = Date.UTC(2026, 5, 1, 10, 0, 0);

  const origCreateOtp = store.authRepos.createOtp.bind(store.authRepos);
  store.authRepos.createOtp = async (input) => {
    const rec = await origCreateOtp(input);
    const target = store.otps.find((item) => item.id === rec.id);
    if (target) target.createdAt = new Date(nowMs);
    rec.createdAt = new Date(nowMs);
    return rec;
  };

  const authService = createHarnessAuthService({
    repos: store.authRepos,
    shopRepos,
    sentOtps,
    getNowMs: () => nowMs,
    cookieOverrides,
  });

  const shopService = createShopService({ shopRepos, authRepos: store.authRepos });
  const app = createApp({
    authService,
    shopService,
    logger: {
      debug: () => undefined,
      info: () => undefined,
      warn: () => undefined,
      error: (_msg, meta) => {
        loggedErrors.push(meta);
      },
    },
  });

  return {
    app,
    sentOtps,
    loggedErrors,
    advanceMs: (ms: number) => {
      nowMs += ms;
    },
  };
}

export async function signInTestUser(
  app: ReturnType<typeof createApp>,
  sentOtps: Array<{ email: string; code: string }>,
  email: string,
) {
  const reqRes = await invokeApp(app, 'POST', AUTH_ROUTES.requestOtp, { body: { email } });
  expect(reqRes.status).toBe(200);
  const otp = sentOtps.filter((item) => item.email === email).pop();
  expect(otp?.code).toMatch(/^\d{6}$/);
  const verifyRes = await invokeApp(app, 'POST', AUTH_ROUTES.verifyOtp, {
    body: { email, code: otp?.code },
  });
  expect(verifyRes.status).toBe(200);
  const cookie = verifyRes.setCookieHeader.split(';')[0] ?? '';
  const session = verifyRes.json<AuthSessionResponse>();
  return {
    cookie,
    csrfToken: session.csrfToken ?? '',
    session,
    rawSetCookie: verifyRes.setCookieHeader,
  };
}
