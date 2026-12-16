import crypto from 'node:crypto';
import { expect } from 'vitest';
import {
  ADMIN_ROUTES,
  BILLING_ROUTES,
  SHOP_ROUTES,
  type OfflinePaymentMode,
  type PaidBillingCycle,
  type SubscriptionPlanDto,
} from '@printdesk/contracts';
import { createRazorpayClient, type RazorpayGateway } from '@printdesk/server-core';
import { createApp } from '../app.js';
import { createAdminService, createBillingService, createShopService } from '../services/index.js';
import { postPlanLifecycle } from './adminTestHelper.js';
import { signInTestUser } from './authHarness.js';
import { invokeApp } from './httpHelper.js';
import { createInMemoryAdminRepo } from './inMemoryAdminRepo.js';
import { createInMemoryAuthStore } from './inMemoryAuthRepo.js';
import { createInMemoryBillingPersistence } from './inMemoryBillingRepo.js';
import { createInMemoryShopRepo } from './inMemoryShopRepo.js';
import { createInMemorySubscriptionPersistence } from './inMemorySubscriptionRepo.js';

export const TEST_RAZORPAY_KEY_ID = 'rzp_test_printdesk_001';
export const TEST_RAZORPAY_KEY_SECRET = 'rzp_secret_for_billing_tests_only_1234';
export const TEST_RAZORPAY_WEBHOOK_SECRET = 'rzp_whsec_for_billing_tests_only_5678';

export type BillingActor = { cookie: string; csrfToken: string };
export type BillingApp = ReturnType<typeof createApp>;

export function signBillingHmac(secret: string, data: string): string {
  return crypto.createHmac('sha256', secret).update(data).digest('hex');
}

export function createBillingTestHarness(options: { razorpayConfigured?: boolean } = {}) {
  const store = createInMemoryAuthStore();
  let nowMs = Date.UTC(2026, 5, 1, 10, 0, 0);
  const now = () => new Date(nowMs);
  const sentOtps: Array<{ email: string; code: string }> = [];
  const shopRepos = createInMemoryShopRepo(store, now);
  const subscriptionPersistence = createInMemorySubscriptionPersistence(store.nextId, now);
  const billingPersistence = createInMemoryBillingPersistence(store.nextId, now);
  const adminRepos = createInMemoryAdminRepo(store, shopRepos.getInternalState);
  const superAdminSet = new Set(['founder@palnadu.dev']);
  const baseGateway = createRazorpayClient(
    options.razorpayConfigured === false
      ? {
          configured: false,
          webhookConfigured: false,
          keyId: null,
          keySecret: null,
          webhookSecret: null,
        }
      : {
          configured: true,
          webhookConfigured: true,
          keyId: TEST_RAZORPAY_KEY_ID,
          keySecret: TEST_RAZORPAY_KEY_SECRET,
          webhookSecret: TEST_RAZORPAY_WEBHOOK_SECRET,
        },
  );
  let rzpOrderSeq = 0;
  const razorpay: RazorpayGateway = {
    ...baseGateway,
    async createOrder(input) {
      if (!baseGateway.isConfigured()) return baseGateway.createOrder(input);
      rzpOrderSeq += 1;
      return {
        id: `order_rzp_test_${rzpOrderSeq}`,
        amount: input.amountMinor,
        currency: input.currency,
        receipt: input.receipt,
      };
    },
  };

  const authService = createBillingAuthService(
    store,
    shopRepos,
    sentOtps,
    () => nowMs,
    (email) => superAdminSet.has(email.trim().toLowerCase()),
  );
  const shopService = createShopService({
    shopRepos,
    subscriptionRepos: subscriptionPersistence.subscriptions,
    authRepos: store.authRepos,
    now,
  });
  const adminService = createAdminService({
    adminRepos,
    planRepos: subscriptionPersistence.plans,
    subscriptionRepos: subscriptionPersistence.subscriptions,
    authRepos: store.authRepos,
    envSuperAdminEmails: [...superAdminSet],
    now,
  });
  const billingService = createBillingService({
    paymentRepos: billingPersistence.payments,
    invoiceRepos: billingPersistence.invoices,
    planRepos: subscriptionPersistence.plans,
    subscriptionRepos: subscriptionPersistence.subscriptions,
    shopRepos,
    authRepos: store.authRepos,
    razorpay,
    now,
  });
  const noop = () => undefined;
  const app = createApp({
    authService,
    adminService,
    billingService,
    shopService,
    logger: { debug: noop, info: noop, warn: noop, error: noop },
  });
  return {
    app,
    sentOtps,
    billingPersistence,
    subscriptionPersistence,
    advanceMs: (ms: number) => {
      nowMs += ms;
    },
  };
}

import { createHarnessAuthService } from './authHarness.js';

function createBillingAuthService(
  store: ReturnType<typeof createInMemoryAuthStore>,
  shopRepos: ReturnType<typeof createInMemoryShopRepo>,
  sentOtps: Array<{ email: string; code: string }>,
  getNowMs: () => number,
  isSuperAdminEmail: (email: string) => boolean,
) {
  return createHarnessAuthService({
    repos: store.authRepos,
    shopRepos,
    sentOtps,
    getNowMs,
    isSuperAdminEmail,
  });
}

export async function setupBillingPlanAndShop() {
  const h = createBillingTestHarness();
  const admin = await signInTestUser(h.app, h.sentOtps, 'founder@palnadu.dev');
  const owner = await signInTestUser(h.app, h.sentOtps, 'owner@printshop.test');
  const createdPlanRes = await invokeApp(h.app, 'POST', ADMIN_ROUTES.plans, {
    headers: { cookie: admin.cookie, 'x-csrf-token': admin.csrfToken },
    body: {
      code: 'pro-tier',
      name: 'Pro Studio',
      monthlyPriceMinor: 49_900,
      yearlyPriceMinor: 499_900,
      maxShopsPerOwner: 1,
      maxStaffPerOwner: 6,
    },
  });
  expect(createdPlanRes.status).toBe(201);
  const plan = createdPlanRes.json<SubscriptionPlanDto>();
  const publishRes = await postPlanLifecycle(h.app, admin, ADMIN_ROUTES.publishPlan, plan.id);
  expect(publishRes.status).toBe(200);
  const shopRes = await invokeApp(h.app, 'POST', SHOP_ROUTES.create, {
    headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
    body: { name: 'Palnadu Studio', slug: 'palnadu-studio' },
  });
  expect(shopRes.status).toBe(201);
  return { h, admin, owner, plan, shop: shopRes.json<{ id: string; slug: string }>() };
}

export function createRzpOrder(
  app: BillingApp,
  owner: BillingActor,
  planId: string,
  billingCycle: PaidBillingCycle = 'MONTHLY',
) {
  return invokeApp(app, 'POST', BILLING_ROUTES.createRazorpayOrder, {
    headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
    body: { planId, billingCycle },
  });
}

export function verifyRzpCheckout(
  app: BillingApp,
  owner: BillingActor,
  body: {
    paymentId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  },
) {
  return invokeApp(app, 'POST', BILLING_ROUTES.verifyRazorpayPayment, {
    headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
    body,
  });
}

export function submitOfflineCharge(
  app: BillingApp,
  owner: BillingActor,
  body: {
    planId: string;
    billingCycle: PaidBillingCycle;
    offlineMode: OfflinePaymentMode;
    referenceNumber: string;
  },
) {
  return invokeApp(app, 'POST', BILLING_ROUTES.submitOfflinePayment, {
    headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
    body,
  });
}
