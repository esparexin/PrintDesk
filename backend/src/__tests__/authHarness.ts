import { expect } from 'vitest';
import { AUTH_ROUTES, type AuthSessionResponse } from '@printdesk/contracts';
import { createApp } from '../app.js';
import { createAccountService, createAuthService, createShopService } from '../services/index.js';
import { invokeApp } from './httpHelper.js';
import { createInMemoryAuthStore } from './inMemoryAuthRepo.js';
import { createInMemoryShopRepo } from './inMemoryShopRepo.js';

function harnessAuthConfig(cookieOverrides?: {
  cookieSecure: boolean;
  cookieSameSite: 'lax' | 'strict' | 'none';
}) {
  return {
    sessionSecret: 'test_secret_with_more_than_thirty_two_characters',
    sessionTtlDays: 7,
    otpExpiryMinutes: 10,
    otpMaxAttempts: 5,
    otpResendCooldownSeconds: 60,
    cookieSecure: cookieOverrides?.cookieSecure ?? false,
    cookieSameSite: cookieOverrides?.cookieSameSite ?? 'lax',
  };
}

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
    config: harnessAuthConfig(input.cookieOverrides),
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

  const stampRecord = <TInput, TRec extends { id: string; createdAt: Date }>(
    createFn: (input: TInput) => Promise<TRec>,
    findTarget: (id: string) => { createdAt: Date } | undefined,
  ) => {
    return async (input: TInput) => {
      const rec = await createFn(input);
      const target = findTarget(rec.id);
      const stamped = new Date(nowMs);
      if (target) target.createdAt = stamped;
      rec.createdAt = stamped;
      return rec;
    };
  };

  store.authRepos.createOtp = stampRecord(store.authRepos.createOtp.bind(store.authRepos), (id) =>
    store.otps.find((item) => item.id === id),
  );
  store.authRepos.createEmailChangeChallenge = stampRecord(
    store.authRepos.createEmailChangeChallenge.bind(store.authRepos),
    (id) => store.emailChanges.find((item) => item.id === id),
  );
  store.authRepos.createSession = stampRecord(
    store.authRepos.createSession.bind(store.authRepos),
    (id) => store.sessions.get(id),
  );

  const authService = createHarnessAuthService({
    repos: store.authRepos,
    shopRepos,
    sentOtps,
    getNowMs: () => nowMs,
    cookieOverrides,
  });

  const accountService = createAccountService({
    repos: store.authRepos,
    shopRepos,
    sendOtpEmail: async ({ email, code }) => {
      sentOtps.push({ email, code });
    },
    config: harnessAuthConfig(cookieOverrides),
    now: () => new Date(nowMs),
  });

  const shopService = createShopService({ shopRepos, authRepos: store.authRepos });
  const app = createApp({
    authService,
    accountService,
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
