import { SUBSCRIPTION_POLICY } from '@printdesk/contracts';
import { Types } from 'mongoose';
import { createConflictError } from '../errors.js';
import type { BillingPaymentRecord, BillingPaymentRepository } from './billingInterfaces.js';
import { BillingPaymentModel, type BillingPaymentDocument } from './models/index.js';
import { isMongoDuplicateKey } from './models/sharedModel.js';

export function mapSharedBillingCharge(
  doc: Pick<
    BillingPaymentDocument,
    'planId' | 'planCode' | 'planName' | 'billingCycle' | 'method' | 'amountMinor' | 'currency'
  >,
) {
  return {
    planId: doc.planId.toString(),
    planCode: doc.planCode,
    planName: doc.planName,
    billingCycle: doc.billingCycle,
    method: doc.method,
    amountMinor: doc.amountMinor,
    currency: doc.currency,
  };
}

function mapPayment(doc: BillingPaymentDocument): BillingPaymentRecord {
  return {
    id: doc._id.toString(),
    ownerUserId: doc.ownerUserId.toString(),
    ownerEmail: doc.ownerEmail,
    ...mapSharedBillingCharge(doc),
    status: doc.status,
    maxShopsPerOwner: doc.maxShopsPerOwner,
    maxStaffPerOwner: doc.maxStaffPerOwner,
    razorpayOrderId: doc.razorpayOrderId,
    razorpayPaymentId: doc.razorpayPaymentId,
    offlineMode: doc.offlineMode,
    referenceNumber: doc.referenceNumber,
    notes: doc.notes,
    rejectedReason: doc.rejectedReason,
    invoiceId: doc.invoiceId ? doc.invoiceId.toString() : null,
    invoiceNumber: doc.invoiceNumber,
    receiptNumber: doc.receiptNumber,
    submittedAt: doc.submittedAt,
    verifiedAt: doc.verifiedAt,
    verifiedByUserId: doc.verifiedByUserId ? doc.verifiedByUserId.toString() : null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function filterAndSliceBilling<T>(
  items: T[],
  page: number,
  limit: number,
  search: string | undefined,
  fields: (item: T) => Array<string | null | undefined>,
): { items: T[]; total: number } {
  const term = search?.trim().toLowerCase() ?? '';
  const filtered = term
    ? items.filter((item) => fields(item).some((v) => (v ?? '').toLowerCase().includes(term)))
    : items;
  const start = (page - 1) * limit;
  return { items: filtered.slice(start, start + limit), total: filtered.length };
}

export function createMongoBillingPaymentRepository(): BillingPaymentRepository {
  return {
    async create(input) {
      const doc = await BillingPaymentModel.create({
        ownerUserId: new Types.ObjectId(input.ownerUserId),
        ownerEmail: input.ownerEmail,
        planId: new Types.ObjectId(input.planId),
        planCode: input.planCode,
        planName: input.planName,
        billingCycle: input.billingCycle,
        method: input.method,
        status: input.status,
        amountMinor: input.amountMinor,
        currency: SUBSCRIPTION_POLICY.currency,
        maxShopsPerOwner: input.maxShopsPerOwner,
        maxStaffPerOwner: input.maxStaffPerOwner,
        razorpayOrderId: input.razorpayOrderId ?? null,
        offlineMode: input.offlineMode ?? null,
        referenceNumber: input.referenceNumber ?? null,
        notes: input.notes ?? null,
        submittedAt: input.submittedAt,
      });
      return mapPayment(doc);
    },

    async attachInvoice(paymentId, invoice) {
      if (!Types.ObjectId.isValid(paymentId) || !Types.ObjectId.isValid(invoice.invoiceId)) {
        return null;
      }
      const doc = await BillingPaymentModel.findByIdAndUpdate(
        paymentId,
        {
          $set: {
            invoiceId: new Types.ObjectId(invoice.invoiceId),
            invoiceNumber: invoice.invoiceNumber,
          },
        },
        { returnDocument: 'after' },
      ).lean<BillingPaymentDocument | null>();
      return doc ? mapPayment(doc) : null;
    },

    async attachRazorpayOrderId(paymentId, razorpayOrderId) {
      if (!Types.ObjectId.isValid(paymentId)) return null;
      const doc = await BillingPaymentModel.findByIdAndUpdate(
        paymentId,
        { $set: { razorpayOrderId } },
        { returnDocument: 'after' },
      ).lean<BillingPaymentDocument | null>();
      return doc ? mapPayment(doc) : null;
    },

    async findById(paymentId) {
      if (!Types.ObjectId.isValid(paymentId)) return null;
      const doc = await BillingPaymentModel.findById(
        paymentId,
      ).lean<BillingPaymentDocument | null>();
      return doc ? mapPayment(doc) : null;
    },

    async findByRazorpayOrderId(razorpayOrderId) {
      const doc = await BillingPaymentModel.findOne({
        razorpayOrderId,
      }).lean<BillingPaymentDocument | null>();
      return doc ? mapPayment(doc) : null;
    },

    async findByRazorpayPaymentId(razorpayPaymentId) {
      const doc = await BillingPaymentModel.findOne({
        razorpayPaymentId,
      }).lean<BillingPaymentDocument | null>();
      return doc ? mapPayment(doc) : null;
    },

    async listByOwner(ownerUserId) {
      if (!Types.ObjectId.isValid(ownerUserId)) return [];
      const docs = await BillingPaymentModel.find({
        ownerUserId: new Types.ObjectId(ownerUserId),
      })
        .sort({ createdAt: -1, _id: -1 })
        .lean<BillingPaymentDocument[]>();
      return docs.map(mapPayment);
    },

    async listAll(filter) {
      const mongoFilter = filter.status ? { status: filter.status } : {};
      const docs = await BillingPaymentModel.find(mongoFilter)
        .sort({ createdAt: -1, _id: -1 })
        .limit(500)
        .lean<BillingPaymentDocument[]>();
      return filterAndSliceBilling(
        docs.map(mapPayment),
        filter.page,
        filter.limit,
        filter.search,
        (p) => [
          p.ownerEmail,
          p.planName,
          p.referenceNumber,
          p.invoiceNumber,
          p.receiptNumber,
          p.razorpayOrderId,
          p.razorpayPaymentId,
        ],
      );
    },

    async markSucceededAtomically(input) {
      if (!Types.ObjectId.isValid(input.paymentId)) return null;
      try {
        const doc = await BillingPaymentModel.findOneAndUpdate(
          {
            _id: new Types.ObjectId(input.paymentId),
            status: { $in: ['INITIATED', 'PENDING_VERIFICATION'] },
          },
          {
            $set: {
              status: 'SUCCEEDED',
              ...(input.razorpayPaymentId !== undefined
                ? { razorpayPaymentId: input.razorpayPaymentId }
                : {}),
              receiptNumber: input.receiptNumber,
              verifiedAt: input.verifiedAt,
              verifiedByUserId:
                input.verifiedByUserId && Types.ObjectId.isValid(input.verifiedByUserId)
                  ? new Types.ObjectId(input.verifiedByUserId)
                  : null,
            },
          },
          { returnDocument: 'after' },
        ).lean<BillingPaymentDocument | null>();
        return doc ? mapPayment(doc) : null;
      } catch (err) {
        if (isMongoDuplicateKey(err)) {
          throw createConflictError('This payment transaction has already been applied');
        }
        throw err;
      }
    },

    async markRejectedAtomically(input) {
      if (!Types.ObjectId.isValid(input.paymentId)) return null;
      const doc = await BillingPaymentModel.findOneAndUpdate(
        { _id: new Types.ObjectId(input.paymentId), status: 'PENDING_VERIFICATION' },
        {
          $set: {
            status: 'REJECTED',
            rejectedReason: input.reason,
            verifiedAt: input.verifiedAt,
            verifiedByUserId: new Types.ObjectId(input.verifiedByUserId),
          },
        },
        { returnDocument: 'after' },
      ).lean<BillingPaymentDocument | null>();
      return doc ? mapPayment(doc) : null;
    },

    async markFailedAtomically(paymentId, reason) {
      if (!Types.ObjectId.isValid(paymentId)) return null;
      const doc = await BillingPaymentModel.findOneAndUpdate(
        { _id: new Types.ObjectId(paymentId), status: 'INITIATED' },
        { $set: { status: 'FAILED', rejectedReason: reason } },
        { returnDocument: 'after' },
      ).lean<BillingPaymentDocument | null>();
      return doc ? mapPayment(doc) : null;
    },
  };
}
