import { SUBSCRIPTION_POLICY } from '@printdesk/contracts';
import { Types } from 'mongoose';
import type { BillingInvoiceRecord, BillingInvoiceRepository } from './billingInterfaces.js';
import { mapSharedBillingCharge } from './billingPaymentRepo.js';
import { queryPagedMongoDocs } from './mongoQueryHelpers.js';
import {
  BillingCounterModel,
  BillingInvoiceModel,
  type BillingInvoiceDocument,
} from './models/index.js';

function mapInvoice(doc: BillingInvoiceDocument): BillingInvoiceRecord {
  return {
    id: doc._id.toString(),
    invoiceNumber: doc.invoiceNumber,
    receiptNumber: doc.receiptNumber,
    ownerUserId: doc.ownerUserId.toString(),
    ownerEmail: doc.ownerEmail,
    shopName: doc.shopName,
    paymentId: doc.paymentId.toString(),
    ...mapSharedBillingCharge(doc),
    status: doc.status,
    periodStart: doc.periodStart,
    periodEnd: doc.periodEnd,
    issuedAt: doc.issuedAt,
    paidAt: doc.paidAt,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

async function nextBillingSequence(prefix: 'INV' | 'RCPT', at: Date): Promise<string> {
  const year = at.getUTCFullYear();
  const key = `${prefix}-${year}`;
  const counter = await BillingCounterModel.findOneAndUpdate(
    { key },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' },
  ).lean<{ seq: number }>();
  return `${key}-${String(counter.seq).padStart(4, '0')}`;
}

export function createMongoBillingInvoiceRepository(): BillingInvoiceRepository {
  return {
    nextReceiptNumber: (at) => nextBillingSequence('RCPT', at),

    async createIssued(input) {
      const invoiceNumber = await nextBillingSequence('INV', input.issuedAt);
      const doc = await BillingInvoiceModel.create({
        invoiceNumber,
        ownerUserId: new Types.ObjectId(input.ownerUserId),
        ownerEmail: input.ownerEmail,
        shopName: input.shopName,
        paymentId: new Types.ObjectId(input.paymentId),
        planId: new Types.ObjectId(input.planId),
        planCode: input.planCode,
        planName: input.planName,
        billingCycle: input.billingCycle,
        method: input.method,
        status: 'ISSUED',
        amountMinor: input.amountMinor,
        currency: SUBSCRIPTION_POLICY.currency,
        issuedAt: input.issuedAt,
      });
      return mapInvoice(doc);
    },

    async findById(invoiceId) {
      if (!Types.ObjectId.isValid(invoiceId)) return null;
      const doc = await BillingInvoiceModel.findById(
        invoiceId,
      ).lean<BillingInvoiceDocument | null>();
      return doc ? mapInvoice(doc) : null;
    },

    async listByOwner(ownerUserId) {
      if (!Types.ObjectId.isValid(ownerUserId)) return [];
      const docs = await BillingInvoiceModel.find({
        ownerUserId: new Types.ObjectId(ownerUserId),
      })
        .sort({ issuedAt: -1, _id: -1 })
        .lean<BillingInvoiceDocument[]>();
      return docs.map(mapInvoice);
    },

    async listAll(filter) {
      const result = await queryPagedMongoDocs<BillingInvoiceDocument>({
        countDocuments: (q) => BillingInvoiceModel.countDocuments(q),
        findPaged: (q, skip, limit) =>
          BillingInvoiceModel.find(q)
            .sort({ issuedAt: -1, _id: -1 })
            .skip(skip)
            .limit(limit)
            .lean<BillingInvoiceDocument[]>(),
        search: filter.search,
        searchFields: ['invoiceNumber', 'receiptNumber', 'ownerEmail', 'shopName', 'planName'],
        page: filter.page,
        limit: filter.limit,
      });
      return { items: result.items.map(mapInvoice), total: result.total };
    },

    async markPaidAtomically(input) {
      if (!Types.ObjectId.isValid(input.invoiceId)) return null;
      const doc = await BillingInvoiceModel.findOneAndUpdate(
        { _id: new Types.ObjectId(input.invoiceId), status: 'ISSUED' },
        {
          $set: {
            status: 'PAID',
            receiptNumber: input.receiptNumber,
            periodStart: input.periodStart,
            periodEnd: input.periodEnd,
            paidAt: input.paidAt,
          },
        },
        { returnDocument: 'after' },
      ).lean<BillingInvoiceDocument | null>();
      return doc ? mapInvoice(doc) : null;
    },

    async markVoid(invoiceId) {
      if (!Types.ObjectId.isValid(invoiceId)) return null;
      const doc = await BillingInvoiceModel.findOneAndUpdate(
        { _id: new Types.ObjectId(invoiceId), status: 'ISSUED' },
        { $set: { status: 'VOID' } },
        { returnDocument: 'after' },
      ).lean<BillingInvoiceDocument | null>();
      return doc ? mapInvoice(doc) : null;
    },
  };
}
