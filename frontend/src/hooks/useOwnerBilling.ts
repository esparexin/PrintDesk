'use client';

import { useCallback, useState } from 'react';
import {
  SubmitOfflinePaymentSchema,
  type BillingInvoiceDto,
  type OwnerBillingOverviewResponse,
  type SubmitOfflinePaymentInput,
} from '@printdesk/contracts';
import {
  createRazorpayOrder,
  getBillingInvoice,
  getBillingOverview,
  submitOfflinePayment,
  verifyRazorpayPayment,
} from '../lib/api/billing';
import { openRazorpayCheckout } from '../lib/razorpayCheckout';
import { validateWithSchema } from '../lib/validation';
import { useAbortableLoad, useAsyncMutation } from './useAsyncMutation';

export interface UseOwnerBillingOptions {
  enabled: boolean;
  onActivated?: () => void;
}

/** Coordinates owner subscription billing overview, Razorpay checkout, offline payments, and invoices. */
export function useOwnerBilling({ enabled, onActivated }: UseOwnerBillingOptions) {
  const [overview, setOverview] = useState<OwnerBillingOverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [selectedInvoice, setSelectedInvoice] = useState<BillingInvoiceDto | null>(null);
  const mutation = useAsyncMutation();

  const refresh = useCallback(() => setReloadNonce((n) => n + 1), []);

  const load = useCallback(
    async (signal: AbortSignal) => {
      void reloadNonce;
      setLoading(true);
      setLoadError(null);
      setOverview(await getBillingOverview({ signal }));
    },
    [reloadNonce],
  );
  const onDone = useCallback(() => setLoading(false), []);

  useAbortableLoad({
    enabled,
    fallbackError: 'Unable to load subscription billing details.',
    onError: setLoadError,
    onDone,
    load,
  });

  const payWithRazorpay = useCallback(
    (planId: string, billingCycle: 'MONTHLY' | 'YEARLY') =>
      mutation.runMutation(async () => {
        const order = await createRazorpayOrder({ planId, billingCycle });
        const outcome = await openRazorpayCheckout(order);
        if (outcome.status === 'DISMISSED') {
          mutation.setNotice(
            'Payment window closed before completion. Refresh if payment was completed in another tab.',
          );
          refresh();
          return;
        }
        const verified = await verifyRazorpayPayment({
          paymentId: order.paymentId,
          razorpayOrderId: outcome.razorpayOrderId,
          razorpayPaymentId: outcome.razorpayPaymentId,
          razorpaySignature: outcome.razorpaySignature,
        });
        refresh();
        onActivated?.();
        mutation.setNotice(
          `Subscription activated. Receipt ${verified.receiptNumber ?? ''} issued.`,
        );
      }, 'Online payment verification failed.'),
    [mutation, onActivated, refresh],
  );

  const submitOffline = useCallback(
    (rawInput: SubmitOfflinePaymentInput) => {
      const checked = validateWithSchema(SubmitOfflinePaymentSchema, rawInput);
      if (!checked.success) {
        mutation.setError(checked.message);
        return Promise.resolve(false);
      }
      return mutation.runMutation(async () => {
        const created = await submitOfflinePayment(checked.data);
        refresh();
        mutation.setNotice(
          `Offline payment ${created.invoiceNumber ?? ''} submitted for Super Admin verification.`,
        );
      }, 'Unable to submit offline payment.');
    },
    [mutation, refresh],
  );

  const openInvoice = useCallback(
    (invoiceId: string) =>
      mutation.runMutation(async () => {
        setSelectedInvoice(await getBillingInvoice(invoiceId));
      }, 'Unable to load invoice details.'),
    [mutation],
  );

  return {
    overview,
    loading,
    loadError,
    busy: mutation.busy,
    error: mutation.error,
    notice: mutation.notice,
    fieldErrors: mutation.fieldErrors,
    selectedInvoice,
    closeInvoice: () => setSelectedInvoice(null),
    refresh,
    payWithRazorpay,
    submitOffline,
    openInvoice,
  };
}
