import { INVOICE_STATUSES } from '@printdesk/contracts';
import { Schema, type Types } from 'mongoose';
import type { BillingInvoiceBase } from '../billingInterfaces.js';
import { SHARED_BILLING_CHARGE_SCHEMA_FIELDS } from './billingPayment.model.js';
import { registerSharedModel } from './sharedModel.js';

export interface BillingInvoiceDocument extends BillingInvoiceBase<Types.ObjectId> {
  _id: Types.ObjectId;
}

const billingInvoiceSchema = new Schema<BillingInvoiceDocument>(
  {
    invoiceNumber: { type: String, required: true },
    receiptNumber: { type: String, default: null },
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    ownerEmail: { type: String, required: true },
    shopName: { type: String, default: null },
    paymentId: { type: Schema.Types.ObjectId, ref: 'BillingPayment', required: true },
    ...SHARED_BILLING_CHARGE_SCHEMA_FIELDS,
    status: { type: String, enum: INVOICE_STATUSES, required: true, default: 'ISSUED' },
    periodStart: { type: Date, default: null },
    periodEnd: { type: Date, default: null },
    issuedAt: { type: Date, required: true },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

billingInvoiceSchema.index({ invoiceNumber: 1 }, { unique: true });
billingInvoiceSchema.index({ receiptNumber: 1 }, { unique: true, sparse: true });
billingInvoiceSchema.index({ ownerUserId: 1, issuedAt: -1 });
billingInvoiceSchema.index({ paymentId: 1 }, { unique: true });

export const BillingInvoiceModel = registerSharedModel<BillingInvoiceDocument>(
  'BillingInvoice',
  billingInvoiceSchema,
);
