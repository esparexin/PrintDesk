import {
  ADMIN_ROUTES,
  SHOP_ROUTES,
  SUBSCRIPTION_POLICY,
  type AdminActivityResponse,
  type AdminDashboardSummaryDto,
  type AdminShopListResponse,
  type AdminShopRowDto,
  type OwnerSubscriptionDto,
  type SubscriptionPlanDto,
  type SubscriptionPlanListResponse,
} from '@printdesk/contracts';
import { describe, expect, it } from 'vitest';
import { patchOwnerSubscription, patchPlan, postPlanLifecycle } from './adminTestHelper.js';
import { createTestHarness, signInTestUser } from './authHarness.js';
import { invokeApp } from './httpHelper.js';

const SUPER_ADMIN_EMAIL = 'founder@palnadu.dev';

async function setupAdminHarness() {
  const h = createTestHarness({ superAdminEmails: [SUPER_ADMIN_EMAIL] });
  const admin = await signInTestUser(h.app, h.sentOtps, SUPER_ADMIN_EMAIL);
  const owner = await signInTestUser(h.app, h.sentOtps, 'owner@printshop.test');
  expect(admin.session.isSuperAdmin).toBe(true);
  expect(owner.session.isSuperAdmin).toBe(false);
  return { h, admin, owner };
}

describe('Phase 10.4B Super Admin API, trial start, plans, and activity', () => {
  it('enforces 401/403 Super Admin authorization and CSRF on admin routes', async () => {
    const { h, admin, owner } = await setupAdminHarness();
    const unauth = await invokeApp(h.app, 'GET', ADMIN_ROUTES.dashboard);
    expect(unauth.status).toBe(401);

    for (const path of [
      ADMIN_ROUTES.dashboard,
      ADMIN_ROUTES.shops,
      ADMIN_ROUTES.plans,
      ADMIN_ROUTES.subscriptions,
      ADMIN_ROUTES.activity,
    ]) {
      const denied = await invokeApp(h.app, 'GET', path, { headers: { cookie: owner.cookie } });
      expect(denied.status).toBe(403);
    }

    const noCsrf = await invokeApp(h.app, 'POST', ADMIN_ROUTES.plans, {
      headers: { cookie: admin.cookie },
      body: {
        code: 'pro-monthly',
        name: 'Pro Plan',
        monthlyPriceMinor: 49900,
        yearlyPriceMinor: 499000,
        maxShopsPerOwner: 1,
        maxStaffPerOwner: 5,
      },
    });
    expect(noCsrf.status).toBe(403);

    const allowed = await invokeApp(h.app, 'GET', ADMIN_ROUTES.dashboard, {
      headers: { cookie: admin.cookie },
    });
    expect(allowed.status).toBe(200);
    expect(allowed.headers['cache-control']).toContain('no-store');
  });

  it('starts 30-day free trial on shop creation and populates dashboard, shop controls, and activity', async () => {
    const { h, admin, owner } = await setupAdminHarness();
    const shopRes = await invokeApp(h.app, 'POST', SHOP_ROUTES.create, {
      headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
      body: { name: 'Palnadu Prints', slug: 'palnadu-prints' },
    });
    expect(shopRes.status).toBe(201);
    const shop = shopRes.json<{ id: string }>();

    const sub = await h.subscriptionPersistence.subscriptions.findByOwnerUserId(
      owner.session.user!.id,
    );
    expect(sub?.status).toBe('TRIAL');
    expect(sub?.maxStaffPerOwner).toBe(SUBSCRIPTION_POLICY.defaultTrialMaxStaffPerOwner);
    expect(sub!.trialEndsAt.getTime() - sub!.trialStartedAt.getTime()).toBe(
      SUBSCRIPTION_POLICY.trialDays * 86_400_000,
    );

    const dashRes = await invokeApp(h.app, 'GET', ADMIN_ROUTES.dashboard, {
      headers: { cookie: admin.cookie },
    });
    expect(dashRes.status).toBe(200);
    expect(dashRes.json<AdminDashboardSummaryDto>()).toMatchObject({
      totalOwners: 1,
      totalShops: 1,
      activeShops: 1,
      trialSubscriptions: 1,
      activeSubscriptions: 0,
      expiredSubscriptions: 0,
    });

    const shopsRes = await invokeApp(h.app, 'GET', `${ADMIN_ROUTES.shops}?search=palnadu`, {
      headers: { cookie: admin.cookie },
    });
    expect(shopsRes.status).toBe(200);
    expect(shopsRes.json<AdminShopListResponse>().items[0]).toMatchObject({
      shopId: shop.id,
      ownerEmail: 'owner@printshop.test',
      subscriptionStatus: 'TRIAL',
      ownerActive: true,
    });

    const disableRes = await invokeApp(
      h.app,
      'PATCH',
      ADMIN_ROUTES.shopStatus.replace(':shopId', shop.id),
      {
        headers: { cookie: admin.cookie, 'x-csrf-token': admin.csrfToken },
        body: { isActive: false, ownerActive: false },
      },
    );
    expect(disableRes.status).toBe(200);
    expect(disableRes.json<AdminShopRowDto>()).toMatchObject({
      isActive: false,
      ownerActive: false,
    });

    const ownerMe = await invokeApp(h.app, 'GET', '/api/v1/auth/me', {
      headers: { cookie: owner.cookie },
    });
    expect(ownerMe.json<{ authenticated: boolean }>().authenticated).toBe(false);

    const actRes = await invokeApp(h.app, 'GET', ADMIN_ROUTES.activity, {
      headers: { cookie: admin.cookie },
    });
    expect(actRes.status).toBe(200);
    const actions = actRes.json<AdminActivityResponse>().items.map((item) => item.action);
    expect(actions).toContain('OWNER_TRIAL_STARTED');
    expect(actions).toContain('ADMIN_SHOP_STATUS_UPDATED');
  });

  it('manages plans dynamically without changing existing locked owner subscription snapshots', async () => {
    const { h, admin, owner } = await setupAdminHarness();
    await invokeApp(h.app, 'POST', SHOP_ROUTES.create, {
      headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
      body: { name: 'Snap Shop', slug: 'snap-shop' },
    });

    const invalidPlan = await invokeApp(h.app, 'POST', ADMIN_ROUTES.plans, {
      headers: { cookie: admin.cookie, 'x-csrf-token': admin.csrfToken },
      body: {
        code: 'bad-plan',
        name: 'Bad Plan',
        monthlyPriceMinor: 0,
        yearlyPriceMinor: 1000,
        maxShopsPerOwner: 1,
        maxStaffPerOwner: 0,
      },
    });
    expect(invalidPlan.status).toBe(400);

    const createPlan = await invokeApp(h.app, 'POST', ADMIN_ROUTES.plans, {
      headers: { cookie: admin.cookie, 'x-csrf-token': admin.csrfToken },
      body: {
        code: 'growth-plan',
        name: 'Growth Plan',
        monthlyPriceMinor: 29900,
        yearlyPriceMinor: 299900,
        maxShopsPerOwner: 1,
        maxStaffPerOwner: 3,
      },
    });
    expect(createPlan.status).toBe(201);
    const plan = createPlan.json<SubscriptionPlanDto>();

    const publishRes = await postPlanLifecycle(h.app, admin, ADMIN_ROUTES.publishPlan, plan.id);
    expect(publishRes.status).toBe(200);
    expect(publishRes.json<SubscriptionPlanDto>().status).toBe('PUBLISHED');

    const assignRes = await patchOwnerSubscription(h.app, admin, owner.session.user!.id, {
      planId: plan.id,
      billingCycle: 'MONTHLY',
    });
    expect(assignRes.status).toBe(200);
    expect(assignRes.json<OwnerSubscriptionDto>()).toMatchObject({
      status: 'ACTIVE',
      lockedPriceMinor: 29900,
      maxStaffPerOwner: 3,
    });

    const editPlan = await patchPlan(h.app, admin, plan.id, {
      monthlyPriceMinor: 59900,
      maxStaffPerOwner: 10,
    });
    expect(editPlan.status).toBe(200);

    const subsList = await invokeApp(h.app, 'GET', ADMIN_ROUTES.subscriptions, {
      headers: { cookie: admin.cookie },
    });
    expect(subsList.json<{ items: OwnerSubscriptionDto[] }>().items[0]).toMatchObject({
      lockedPriceMinor: 29900,
      maxStaffPerOwner: 3,
    });

    const archiveRes = await postPlanLifecycle(h.app, admin, ADMIN_ROUTES.archivePlan, plan.id);
    expect(archiveRes.status).toBe(200);
    const editArchived = await patchPlan(h.app, admin, plan.id, {
      name: 'Mutated After Archive',
    });
    expect(editArchived.status).toBe(409);

    const allPlans = await invokeApp(h.app, 'GET', ADMIN_ROUTES.plans, {
      headers: { cookie: admin.cookie },
    });
    expect(allPlans.json<SubscriptionPlanListResponse>().items[0]?.status).toBe('ARCHIVED');
  });
});
