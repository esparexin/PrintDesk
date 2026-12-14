import { describe, expect, it } from 'vitest';
import {
  AdminOfflinePaymentDecisionSchema,
  BILLING_ROUTES,
  computeSubscriptionRenewalWindow,
  CreateRazorpayOrderSchema,
  resolvePlanCyclePriceMinor,
  SubmitOfflinePaymentSchema,
} from '../billing.js';

describe('Phase 10.5A billing contracts and renewal math', () => {
  it('validates checkout, offline payment, and admin approval/rejection schemas strictly', () => {
    expect(BILLING_ROUTES.razorpayWebhook).toBe('/api/v1/webhooks/razorpay');
    expect(
      CreateRazorpayOrderSchema.safeParse({ planId: 'plan_1', billingCycle: 'MONTHLY' }).success,
    ).toBe(true);
    expect(
      CreateRazorpayOrderSchema.safeParse({ planId: 'plan_1', billingCycle: 'TRIAL' }).success,
    ).toBe(false);

    expect(
      SubmitOfflinePaymentSchema.safeParse({
        planId: 'plan_1',
        billingCycle: 'YEARLY',
        offlineMode: 'UPI',
        referenceNumber: 'UTR-9911223344',
      }).success,
    ).toBe(true);
    expect(
      SubmitOfflinePaymentSchema.safeParse({
        planId: 'plan_1',
        billingCycle: 'YEARLY',
        offlineMode: 'UPI',
        referenceNumber: '12',
      }).success,
    ).toBe(false);

    expect(AdminOfflinePaymentDecisionSchema.safeParse({ decision: 'APPROVE' }).success).toBe(true);
    expect(AdminOfflinePaymentDecisionSchema.safeParse({ decision: 'REJECT' }).success).toBe(false);
    expect(
      AdminOfflinePaymentDecisionSchema.safeParse({
        decision: 'REJECT',
        rejectionReason: 'UTR reference did not match bank statement',
      }).success,
    ).toBe(true);
  });

  it('computes authoritative minor prices and extends remaining active paid period without losing days', () => {
    const plan = { monthlyPriceMinor: 29900, yearlyPriceMinor: 299900 };
    expect(resolvePlanCyclePriceMinor(plan, 'MONTHLY')).toBe(29900);
    expect(resolvePlanCyclePriceMinor(plan, 'YEARLY')).toBe(299900);

    const now = new Date(Date.UTC(2026, 5, 1, 10, 0, 0));
    const trialWin = computeSubscriptionRenewalWindow({
      currentStatus: 'TRIAL',
      currentPeriodEnd: null,
      cycle: 'MONTHLY',
      now,
    });
    expect(trialWin.periodStart.getTime()).toBe(now.getTime());
    expect(trialWin.periodEnd.getTime() - trialWin.periodStart.getTime()).toBe(30 * 86_400_000);

    const futureEnd = new Date(now.getTime() + 10 * 86_400_000);
    const activeRenewal = computeSubscriptionRenewalWindow({
      currentStatus: 'ACTIVE',
      currentPeriodEnd: futureEnd,
      cycle: 'YEARLY',
      now,
    });
    expect(activeRenewal.periodStart.getTime()).toBe(futureEnd.getTime());
    expect(activeRenewal.periodEnd.getTime() - futureEnd.getTime()).toBe(365 * 86_400_000);
  });
});
