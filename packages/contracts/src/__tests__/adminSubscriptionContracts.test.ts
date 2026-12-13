import { describe, expect, it } from 'vitest';
import {
  ADMIN_ROUTES,
  AdminUpdateOwnerSubscriptionSchema,
  AdminUpdateShopStatusSchema,
  canAddOwnerStaff,
  computeTrialWindow,
  CreateSubscriptionPlanSchema,
  isOwnerSubscriptionAcceptingOrders,
  resolveEffectiveOwnerSubscriptionStatus,
  SUBSCRIPTION_POLICY,
  UpdateSubscriptionPlanSchema,
} from '../index.js';

describe('Phase 10.4a Super Admin and subscription contracts', () => {
  it('enforces positive integer plan pricing and limits without zero/null fallbacks', () => {
    expect(ADMIN_ROUTES.dashboard).toBe('/api/v1/admin/dashboard');
    expect(SUBSCRIPTION_POLICY.trialDays).toBe(30);

    const valid = CreateSubscriptionPlanSchema.parse({
      code: 'Starter-Shop',
      name: 'Starter Plan',
      monthlyPriceMinor: 49_900,
      yearlyPriceMinor: 499_900,
      maxShopsPerOwner: 1,
      maxStaffPerOwner: 5,
    });
    expect(valid.code).toBe('starter-shop');

    for (const badPrice of [0, -100, 12.5, null, undefined]) {
      expect(() =>
        CreateSubscriptionPlanSchema.parse({
          code: 'bad',
          name: 'Bad Plan',
          monthlyPriceMinor: badPrice,
          yearlyPriceMinor: 100_000,
          maxShopsPerOwner: 1,
          maxStaffPerOwner: 2,
        }),
      ).toThrow();
    }

    for (const badLimit of [0, -1, null, undefined]) {
      expect(() =>
        CreateSubscriptionPlanSchema.parse({
          code: 'bad-limit',
          name: 'Bad Limit',
          monthlyPriceMinor: 10_000,
          yearlyPriceMinor: 100_000,
          maxShopsPerOwner: 1,
          maxStaffPerOwner: badLimit,
        }),
      ).toThrow();
    }

    expect(() => UpdateSubscriptionPlanSchema.parse({})).toThrow();
    expect(UpdateSubscriptionPlanSchema.parse({ maxStaffPerOwner: 10 }).maxStaffPerOwner).toBe(10);
    expect(() => AdminUpdateShopStatusSchema.parse({})).toThrow();
    expect(() => AdminUpdateOwnerSubscriptionSchema.parse({})).toThrow();
  });

  it('computes 30-day trials, expiry transitions, order acceptance, and staff quotas', () => {
    const start = new Date('2026-12-01T00:00:00.000Z');
    const { trialStartedAt, trialEndsAt } = computeTrialWindow(start);
    expect(trialStartedAt.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(trialEndsAt.toISOString()).toBe('2026-12-31T00:00:00.000Z');

    const beforeExpiry = Date.parse('2026-12-15T00:00:00.000Z');
    const afterExpiry = Date.parse('2027-01-01T00:00:00.000Z');
    const trialSub = { status: 'TRIAL' as const, trialEndsAt, currentPeriodEnd: null };
    expect(resolveEffectiveOwnerSubscriptionStatus(trialSub, beforeExpiry)).toBe('TRIAL');
    expect(isOwnerSubscriptionAcceptingOrders(trialSub, beforeExpiry)).toBe(true);
    expect(resolveEffectiveOwnerSubscriptionStatus(trialSub, afterExpiry)).toBe('EXPIRED');
    expect(isOwnerSubscriptionAcceptingOrders(trialSub, afterExpiry)).toBe(false);

    const activeSub = {
      status: 'ACTIVE' as const,
      trialEndsAt,
      currentPeriodEnd: new Date('2027-02-01T00:00:00.000Z'),
    };
    expect(isOwnerSubscriptionAcceptingOrders(activeSub, afterExpiry)).toBe(true);
    expect(
      isOwnerSubscriptionAcceptingOrders(activeSub, Date.parse('2027-02-02T00:00:00.000Z')),
    ).toBe(false);

    expect(canAddOwnerStaff(1, 2)).toBe(true);
    expect(canAddOwnerStaff(2, 2)).toBe(false);
  });
});
