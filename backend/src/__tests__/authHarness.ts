import { expect } from 'vitest';
import {
  AUTH_ROUTES,
  SHOP_ROUTES,
  type AuthSessionResponse,
  type UserRole,
} from '@printdesk/contracts';
import type { MongoOrderPersistence, OrderStorageAdapter } from '@printdesk/server-core';
import { createApp } from '../app.js';
import {
  createAccountService,
  createAdminService,
  createAuthService,
  createShopService,
  createStaffInvitationService,
} from '../services/index.js';
import { invokeApp } from './httpHelper.js';
import { createInMemoryAdminRepo } from './inMemoryAdminRepo.js';
import { createInMemoryPlatformRbacRepo } from './inMemoryPlatformRbacRepo.js';
import { createInMemorySubscriptionPersistence } from './inMemorySubscriptionRepo.js';
import { createInMemoryAuthStore } from './inMemoryAuthRepo.js';
import {
  createInMemoryActivityRepo,
  createInMemoryInvitationRepo,
} from './inMemoryInvitationRepo.js';
import { createInMemoryShopRepo } from './inMemoryShopRepo.js';

export interface SentInviteRecord {
  email: string;
  shopName: string;
  role: UserRole;
  inviteUrl: string;
  expiresInHours: number;
}

type CookieOverrides = { cookieSecure: boolean; cookieSameSite: 'lax' | 'strict' | 'none' };

function harnessAuthConfig(cookieOverrides?: CookieOverrides) {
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
  platformRbacRepos?: ReturnType<typeof createInMemoryPlatformRbacRepo>;
  sentOtps: Array<{ email: string; code: string }>;
  getNowMs: () => number;
  isSuperAdminEmail?: (email: string) => boolean;
  cookieOverrides?: CookieOverrides;
}) {
  return createAuthService({
    repos: input.repos,
    shopRepos: input.shopRepos,
    ...(input.platformRbacRepos ? { platformRbacRepos: input.platformRbacRepos } : {}),
    sendOtpEmail: async ({ email, code }) => void input.sentOtps.push({ email, code }),
    config: harnessAuthConfig(input.cookieOverrides),
    ...(input.isSuperAdminEmail ? { isSuperAdminEmail: input.isSuperAdminEmail } : {}),
    now: () => new Date(input.getNowMs()),
  });
}

export function createTestHarness(
  cookieOverrides?: Partial<CookieOverrides> & {
    superAdminEmails?: string[];
    storage?: OrderStorageAdapter | null;
    orderPersistence?: Pick<MongoOrderPersistence, 'orders' | 'cleanup'>;
  },
) {
  const store = createInMemoryAuthStore();
  let nowMs = Date.UTC(2026, 5, 1, 10, 0, 0);
  const shopRepos = createInMemoryShopRepo(store, () => new Date(nowMs));
  const sentOtps: Array<{ email: string; code: string }> = [];
  const sentInvites: SentInviteRecord[] = [];
  const loggedErrors: unknown[] = [];
  const now = () => new Date(nowMs);
  const invitationRepos = createInMemoryInvitationRepo(store, shopRepos, () => nowMs);
  const activityRepos = createInMemoryActivityRepo(store);
  const subscriptionPersistence = createInMemorySubscriptionPersistence(store.nextId, now);
  const adminRepos = createInMemoryAdminRepo(store, shopRepos.getInternalState);
  const platformRbacRepos = createInMemoryPlatformRbacRepo(store, shopRepos.getInternalState, now);
  const superAdminSet = new Set(
    (cookieOverrides?.superAdminEmails ?? []).map((email) => email.trim().toLowerCase()),
  );
  const isSuperAdminEmail = (email: string) => superAdminSet.has(email.trim().toLowerCase());
  const normalizedCookies =
    cookieOverrides?.cookieSecure !== undefined && cookieOverrides.cookieSameSite !== undefined
      ? {
          cookieSecure: cookieOverrides.cookieSecure,
          cookieSameSite: cookieOverrides.cookieSameSite,
        }
      : undefined;

  const stampRecord =
    <TInput, TRec extends { id: string; createdAt: Date }>(
      fn: (input: TInput) => Promise<TRec>,
      find: (id: string) => { createdAt: Date } | undefined,
    ) =>
    async (input: TInput) => {
      const rec = await fn(input);
      const target = find(rec.id);
      if (target) target.createdAt = now();
      rec.createdAt = now();
      return rec;
    };
  const ar = store.authRepos;
  ar.createOtp = stampRecord(ar.createOtp.bind(ar), (id) => store.otps.find((i) => i.id === id));
  ar.createEmailChangeChallenge = stampRecord(ar.createEmailChangeChallenge.bind(ar), (id) =>
    store.emailChanges.find((i) => i.id === id),
  );
  ar.createSession = stampRecord(ar.createSession.bind(ar), (id) => store.sessions.get(id));

  const config = harnessAuthConfig(normalizedCookies);
  const sendOtpEmail = async ({ email, code }: { email: string; code: string }) =>
    void sentOtps.push({ email, code });

  const authService = createHarnessAuthService({
    repos: store.authRepos,
    shopRepos,
    platformRbacRepos,
    sentOtps,
    getNowMs: () => nowMs,
    isSuperAdminEmail,
    ...(normalizedCookies ? { cookieOverrides: normalizedCookies } : {}),
  });

  const accountService = createAccountService({
    repos: store.authRepos,
    shopRepos,
    platformRbacRepos,
    sendOtpEmail,
    config,
    isSuperAdminEmail,
    now,
  });

  const shopService = createShopService({
    shopRepos,
    activityRepos,
    subscriptionRepos: subscriptionPersistence.subscriptions,
    ...(cookieOverrides?.orderPersistence
      ? { orderPersistence: cookieOverrides.orderPersistence }
      : {}),
    onAfterDeleteShop: invitationRepos.revokeAllForShop,
    storage: cookieOverrides?.storage ?? null,
    authRepos: store.authRepos,
    now,
  });
  const invitationService = createStaffInvitationService({
    shopRepos,
    invitationRepos,
    subscriptionRepos: subscriptionPersistence.subscriptions,
    authRepos: store.authRepos,
    sendInvitationEmail: async (payload) => void sentInvites.push(payload),
    tokenSecret: config.sessionSecret,
    appBaseUrl: 'https://printdesk.test',
    now,
  });
  const adminService = createAdminService({
    adminRepos,
    planRepos: subscriptionPersistence.plans,
    subscriptionRepos: subscriptionPersistence.subscriptions,
    authRepos: store.authRepos,
    envSuperAdminEmails: cookieOverrides?.superAdminEmails ?? [],
    now,
  });
  const app = createApp({
    authService,
    accountService,
    adminService,
    shopService,
    invitationService,
    logger: {
      debug: () => undefined,
      info: () => undefined,
      warn: () => undefined,
      error: (_m, meta) => void loggedErrors.push(meta),
    },
  });
  return {
    app,
    store,
    platformRbacRepos,
    sentOtps,
    sentInvites,
    loggedErrors,
    subscriptionPersistence,
    advanceMs: (ms: number) => void (nowMs += ms),
  };
}

export async function inviteAndAcceptMember(input: {
  app: ReturnType<typeof createApp>;
  sentInvites: SentInviteRecord[];
  owner: { cookie: string; csrfToken: string };
  invitee: { cookie: string; csrfToken: string; email: string };
  shopId: string;
  role?: UserRole;
}) {
  const inviteRes = await invokeApp(
    input.app,
    'POST',
    SHOP_ROUTES.invitations.replace(':shopId', input.shopId),
    {
      headers: { cookie: input.owner.cookie, 'x-csrf-token': input.owner.csrfToken },
      body: { email: input.invitee.email, role: input.role ?? 'OPERATOR' },
    },
  );
  expect(inviteRes.status).toBe(201);
  const sent = input.sentInvites.filter((i) => i.email === input.invitee.email).pop();
  const token = new URL(sent?.inviteUrl ?? 'https://x/?invite=').searchParams.get('invite') ?? '';
  expect(token.length).toBeGreaterThan(15);
  const acceptRes = await invokeApp(input.app, 'POST', SHOP_ROUTES.acceptInvitation, {
    headers: { cookie: input.invitee.cookie, 'x-csrf-token': input.invitee.csrfToken },
    body: { token },
  });
  expect(acceptRes.status).toBe(200);
  return { invite: inviteRes.json<{ id: string }>(), token, accepted: acceptRes.json() };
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
