import { SUBSCRIPTION_POLICY } from '@printdesk/contracts';
import type {
  BillingInvoiceRecord,
  BillingInvoiceRepository,
  BillingPaymentRecord,
  BillingPaymentRepository,
} from '@printdesk/server-core';
import { filterAndPaginate } from '../repositories/admin.repo.js';

export function createInMemoryBillingPersistence(
  nextId: (prefix: string) => string,
  getNow: () => Date,
): {
  payments: BillingPaymentRepository;
  invoices: BillingInvoiceRepository;
} {
  const paymentMap = new Map<string, BillingPaymentRecord>();
  const invoiceMap = new Map<string, BillingInvoiceRecord>();
  let seq = 0;

  function formatDocNumber(prefix: 'INV' | 'RCPT', at: Date, value: number): string {
    const ym = `${at.getUTCFullYear()}${String(at.getUTCMonth() + 1).padStart(2, '0')}`;
    return `${prefix}-${ym}-${String(value).padStart(4, '0')}`;
  }

  const payments: BillingPaymentRepository = {
    async create(input) {
      const now = getNow();
      const rec: BillingPaymentRecord = {
        ...input,
        id: nextId('pay'),
        currency: SUBSCRIPTION_POLICY.currency,
        razorpayOrderId: input.razorpayOrderId ?? null,
        razorpayPaymentId: null,
        offlineMode: input.offlineMode ?? null,
        referenceNumber: input.referenceNumber ?? null,
        notes: input.notes ?? null,
        rejectedReason: null,
        invoiceId: null,
        invoiceNumber: null,
        receiptNumber: null,
        verifiedAt: null,
        verifiedByUserId: null,
        createdAt: now,
        updatedAt: now,
      };
      paymentMap.set(rec.id, rec);
      return { ...rec };
    },
    async attachInvoice(paymentId, invoice) {
      const p = paymentMap.get(paymentId);
      if (!p) return null;
      p.invoiceId = invoice.invoiceId;
      p.invoiceNumber = invoice.invoiceNumber;
      p.updatedAt = getNow();
      return { ...p };
    },
    async attachRazorpayOrderId(paymentId, razorpayOrderId) {
      const p = paymentMap.get(paymentId);
      if (!p) return null;
      p.razorpayOrderId = razorpayOrderId;
      p.updatedAt = getNow();
      return { ...p };
    },
    findById: async (id) => {
      const p = paymentMap.get(id);
      return p ? { ...p } : null;
    },
    findByRazorpayOrderId: async (orderId) => {
      const p = [...paymentMap.values()].find((item) => item.razorpayOrderId === orderId);
      return p ? { ...p } : null;
    },
    findByRazorpayPaymentId: async (rzpPaymentId) => {
      const p = [...paymentMap.values()].find((item) => item.razorpayPaymentId === rzpPaymentId);
      return p ? { ...p } : null;
    },
    listByOwner: async (ownerUserId) =>
      [...paymentMap.values()]
        .filter((p) => p.ownerUserId === ownerUserId)
        .sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime())
        .map((p) => ({ ...p })),
    listAll: async (filter) => {
      const rows = [...paymentMap.values()]
        .filter((p) => !filter.status || p.status === filter.status)
        .sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime());
      return filterAndPaginate(rows, filter, (p) => [
        p.ownerEmail,
        p.planCode,
        p.planName,
        p.referenceNumber,
        p.razorpayOrderId,
        p.razorpayPaymentId,
        p.invoiceNumber,
        p.receiptNumber,
      ]);
    },
    async markSucceededAtomically(input) {
      const p = paymentMap.get(input.paymentId);
      if (!p || (p.status !== 'INITIATED' && p.status !== 'PENDING_VERIFICATION')) return null;
      p.status = 'SUCCEEDED';
      if (input.razorpayPaymentId) p.razorpayPaymentId = input.razorpayPaymentId;
      p.receiptNumber = input.receiptNumber;
      p.verifiedAt = input.verifiedAt;
      p.verifiedByUserId = input.verifiedByUserId ?? null;
      p.updatedAt = getNow();
      return { ...p };
    },
    async markRejectedAtomically(input) {
      const p = paymentMap.get(input.paymentId);
      if (!p || p.status !== 'PENDING_VERIFICATION') return null;
      p.status = 'REJECTED';
      p.rejectedReason = input.reason;
      p.verifiedAt = input.verifiedAt;
      p.verifiedByUserId = input.verifiedByUserId;
      p.updatedAt = getNow();
      return { ...p };
    },
    async markFailedAtomically(paymentId, reason) {
      const p = paymentMap.get(paymentId);
      if (!p || p.status !== 'INITIATED') return null;
      p.status = 'FAILED';
      p.rejectedReason = reason;
      p.updatedAt = getNow();
      return { ...p };
    },
  };

  const invoices: BillingInvoiceRepository = {
    nextReceiptNumber: async (at) => {
      seq += 1;
      return formatDocNumber('RCPT', at, seq);
    },
    async createIssued(input) {
      seq += 1;
      const now = getNow();
      const rec: BillingInvoiceRecord = {
        ...input,
        id: nextId('inv'),
        invoiceNumber: formatDocNumber('INV', input.issuedAt, seq),
        receiptNumber: null,
        status: 'ISSUED',
        currency: SUBSCRIPTION_POLICY.currency,
        periodStart: null,
        periodEnd: null,
        paidAt: null,
        createdAt: now,
        updatedAt: now,
      };
      invoiceMap.set(rec.id, rec);
      return { ...rec };
    },
    findById: async (id) => {
      const inv = invoiceMap.get(id);
      return inv ? { ...inv } : null;
    },
    listByOwner: async (ownerUserId) =>
      [...invoiceMap.values()]
        .filter((inv) => inv.ownerUserId === ownerUserId)
        .sort((a, b) => b.issuedAt.getTime() - a.issuedAt.getTime())
        .map((inv) => ({ ...inv })),
    listAll: async (filter) => {
      const rows = [...invoiceMap.values()].sort(
        (a, b) => b.issuedAt.getTime() - a.issuedAt.getTime(),
      );
      return filterAndPaginate(rows, filter, (inv) => [
        inv.invoiceNumber,
        inv.receiptNumber,
        inv.ownerEmail,
        inv.shopName,
        inv.planName,
      ]);
    },
    async markPaidAtomically(input) {
      const inv = invoiceMap.get(input.invoiceId);
      if (!inv || inv.status !== 'ISSUED') return null;
      inv.status = 'PAID';
      inv.receiptNumber = input.receiptNumber;
      inv.periodStart = input.periodStart;
      inv.periodEnd = input.periodEnd;
      inv.paidAt = input.paidAt;
      inv.updatedAt = getNow();
      return { ...inv };
    },
    async markVoid(invoiceId) {
      const inv = invoiceMap.get(invoiceId);
      if (!inv || inv.status !== 'ISSUED') return null;
      inv.status = 'VOID';
      inv.updatedAt = getNow();
      return { ...inv };
    },
  };

  return { payments, invoices };
}
