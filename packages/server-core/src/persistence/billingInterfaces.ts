import type {
  InvoiceStatus,
  OfflinePaymentMode,
  PaidBillingCycle,
  PaymentMethod,
  PaymentStatus,
  SUBSCRIPTION_POLICY,
} from '@printdesk/contracts';

export interface BillingPaymentBase<TObjectId> {
  ownerUserId: TObjectId;
  ownerEmail: string | null;
  planId: TObjectId;
  planCode: string;
  planName: string;
  billingCycle: PaidBillingCycle;
  method: PaymentMethod;
  status: PaymentStatus;
  amountMinor: number;
  currency: typeof SUBSCRIPTION_POLICY.currency;
  maxShopsPerOwner: number;
  maxStaffPerOwner: number;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  offlineMode: OfflinePaymentMode | null;
  referenceNumber: string | null;
  notes: string | null;
  rejectedReason: string | null;
  invoiceId: TObjectId | null;
  invoiceNumber: string | null;
  receiptNumber: string | null;
  submittedAt: Date;
  verifiedAt: Date | null;
  verifiedByUserId: TObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface BillingPaymentRecord extends BillingPaymentBase<string> {
  id: string;
}

export interface BillingInvoiceBase<TObjectId> {
  invoiceNumber: string;
  receiptNumber: string | null;
  ownerUserId: TObjectId;
  ownerEmail: string;
  shopName: string | null;
  paymentId: TObjectId;
  planId: TObjectId;
  planCode: string;
  planName: string;
  billingCycle: PaidBillingCycle;
  method: PaymentMethod;
  status: InvoiceStatus;
  amountMinor: number;
  currency: typeof SUBSCRIPTION_POLICY.currency;
  periodStart: Date | null;
  periodEnd: Date | null;
  issuedAt: Date;
  paidAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface BillingInvoiceRecord extends BillingInvoiceBase<string> {
  id: string;
}

export interface CreateBillingPaymentInput {
  ownerUserId: string;
  ownerEmail: string;
  planId: string;
  planCode: string;
  planName: string;
  billingCycle: PaidBillingCycle;
  method: PaymentMethod;
  status: Extract<PaymentStatus, 'INITIATED' | 'PENDING_VERIFICATION'>;
  amountMinor: number;
  maxShopsPerOwner: number;
  maxStaffPerOwner: number;
  razorpayOrderId?: string | null;
  offlineMode?: OfflinePaymentMode | null;
  referenceNumber?: string | null;
  notes?: string | null;
  submittedAt: Date;
}

export interface CreateBillingInvoiceInput {
  ownerUserId: string;
  ownerEmail: string;
  shopName: string | null;
  paymentId: string;
  planId: string;
  planCode: string;
  planName: string;
  billingCycle: PaidBillingCycle;
  method: PaymentMethod;
  amountMinor: number;
  issuedAt: Date;
}

export interface BillingListFilter {
  page: number;
  limit: number;
  search?: string | undefined;
  status?: PaymentStatus | undefined;
}

export interface BillingPaymentRepository {
  create(input: CreateBillingPaymentInput): Promise<BillingPaymentRecord>;
  attachInvoice(
    paymentId: string,
    invoice: { invoiceId: string; invoiceNumber: string },
  ): Promise<BillingPaymentRecord | null>;
  attachRazorpayOrderId(
    paymentId: string,
    razorpayOrderId: string,
  ): Promise<BillingPaymentRecord | null>;
  findById(paymentId: string): Promise<BillingPaymentRecord | null>;
  findByRazorpayOrderId(razorpayOrderId: string): Promise<BillingPaymentRecord | null>;
  findByRazorpayPaymentId(razorpayPaymentId: string): Promise<BillingPaymentRecord | null>;
  listByOwner(ownerUserId: string): Promise<BillingPaymentRecord[]>;
  listAll(filter: BillingListFilter): Promise<{ items: BillingPaymentRecord[]; total: number }>;
  markSucceededAtomically(input: {
    paymentId: string;
    razorpayPaymentId?: string | null;
    receiptNumber: string;
    verifiedAt: Date;
    verifiedByUserId?: string | null;
  }): Promise<BillingPaymentRecord | null>;
  markRejectedAtomically(input: {
    paymentId: string;
    reason: string;
    verifiedAt: Date;
    verifiedByUserId: string;
  }): Promise<BillingPaymentRecord | null>;
  markFailedAtomically(paymentId: string, reason: string): Promise<BillingPaymentRecord | null>;
}

export interface BillingInvoiceRepository {
  nextReceiptNumber(at: Date): Promise<string>;
  createIssued(input: CreateBillingInvoiceInput): Promise<BillingInvoiceRecord>;
  findById(invoiceId: string): Promise<BillingInvoiceRecord | null>;
  listByOwner(ownerUserId: string): Promise<BillingInvoiceRecord[]>;
  listAll(filter: {
    page: number;
    limit: number;
    search?: string | undefined;
  }): Promise<{ items: BillingInvoiceRecord[]; total: number }>;
  markPaidAtomically(input: {
    invoiceId: string;
    receiptNumber: string;
    periodStart: Date;
    periodEnd: Date;
    paidAt: Date;
  }): Promise<BillingInvoiceRecord | null>;
  markVoid(invoiceId: string): Promise<BillingInvoiceRecord | null>;
}
