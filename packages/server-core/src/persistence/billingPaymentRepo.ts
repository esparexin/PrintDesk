import { SUBSCRIPTION_POLICY } from '@printdesk/contracts';
import { Types } from 'mongoose';
import { createConflictError } from '../errors.js';
import type { BillingPaymentRecord, BillingPaymentRepository } from './billingInterfaces.js';
import { BillingPaymentModel, type BillingPaymentDocument } from './models/index.js';
import { isMongoDuplicateKey } from './models/sharedModel.js';
import { queryPagedMongoDocs } from './mongoQueryHelpers.js';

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
      const result = await queryPagedMongoDocs<BillingPaymentDocument>({
        countDocuments: (q) => BillingPaymentModel.countDocuments(q),
        findPaged: (q, skip, limit) =>
          BillingPaymentModel.find(q)
            .sort({ createdAt: -1, _id: -1 })
            .skip(skip)
            .limit(limit)
            .lean<BillingPaymentDocument[]>(),
        ...(filter.status ? { baseFilter: { status: filter.status } } : {}),
        search: filter.search,
        searchFields: [
          'ownerEmail',
          'planName',
          'referenceNumber',
          'invoiceNumber',
          'receiptNumber',
          'razorpayOrderId',
          'razorpayPaymentId',
        ],
        page: filter.page,
        limit: filter.limit,
      });
      return { items: result.items.map(mapPayment), total: result.total };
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
