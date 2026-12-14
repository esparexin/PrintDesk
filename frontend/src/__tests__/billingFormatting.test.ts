import { describe, expect, it } from 'vitest';
import {
  formatBillingCycleLabel,
  formatInvoiceValidityWindow,
  getInvoiceStatusTone,
  getPaymentStatusTone,
} from '../lib/billingFormatting';

describe('billing formatting helpers', () => {
  it('maps payment and invoice statuses to semantic badge tones', () => {
    expect(getPaymentStatusTone('SUCCEEDED')).toBe('success');
    expect(getPaymentStatusTone('PENDING_VERIFICATION')).toBe('info');
    expect(getPaymentStatusTone('INITIATED')).toBe('info');
    expect(getPaymentStatusTone('REJECTED')).toBe('danger');
    expect(getPaymentStatusTone('FAILED')).toBe('danger');

    expect(getInvoiceStatusTone('PAID')).toBe('success');
    expect(getInvoiceStatusTone('ISSUED')).toBe('info');
    expect(getInvoiceStatusTone('VOID')).toBe('neutral');
  });

  it('formats billing cycles and invoice validity ranges safely', () => {
    expect(formatBillingCycleLabel('MONTHLY')).toContain('30 days');
    expect(formatBillingCycleLabel('YEARLY')).toContain('365 days');
    const pendingMsg = formatInvoiceValidityWindow({
      id: 'inv_1',
      invoiceNumber: 'INV-202606-0001',
      receiptNumber: null,
      ownerUserId: 'u_1',
      ownerEmail: 'owner@shop.test',
      shopName: 'Studio',
      paymentId: 'pay_1',
      planId: 'p_1',
      planCode: 'pro',
      planName: 'Pro',
      billingCycle: 'MONTHLY',
      method: 'OFFLINE',
      status: 'ISSUED',
      amountMinor: 49900,
      currency: 'INR',
      periodStart: null,
      periodEnd: null,
      issuedAt: '2026-06-01T10:00:00.000Z',
      paidAt: null,
    });
    expect(pendingMsg).toBe('Pending payment verification');
  });
});
