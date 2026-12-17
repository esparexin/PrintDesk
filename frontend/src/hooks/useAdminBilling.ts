'use client';

import { useCallback, useState } from 'react';
import {
  AdminOfflinePaymentDecisionSchema,
  type AdminBillingConfigDto,
  type BillingInvoiceDto,
  type BillingPaymentDto,
  type PaginationMeta,
  type PaymentStatus,
} from '@printdesk/contracts';
import {
  decideAdminOfflinePayment,
  getAdminBillingConfig,
  getBillingInvoice,
  listAdminInvoices,
  listAdminPayments,
} from '../lib/api/billing';
import { validateWithSchema } from '../lib/validation';
import { useAbortableLoad, useAsyncMutation } from './useAsyncMutation';
import { useDebouncedValue } from './useDebouncedValue';

export type AdminBillingSubView = 'payments' | 'invoices' | 'config';

/** Coordinates Super Admin payment verification queue, invoice ledger, and approval/rejection actions. */
export function useAdminBilling(enabled: boolean, externalReloadKey = 0) {
  const [subView, setSubView] = useState<AdminBillingSubView>('payments');
  const [payments, setPayments] = useState<BillingPaymentDto[]>([]);
  const [paymentsPagination, setPaymentsPagination] = useState<PaginationMeta | null>(null);
  const [paymentsPage, setPaymentsPage] = useState(1);
  const [statusFilter, setStatusFilterState] = useState<PaymentStatus | ''>('');
  const [invoices, setInvoices] = useState<BillingInvoiceDto[]>([]);
  const [invoicesPagination, setInvoicesPagination] = useState<PaginationMeta | null>(null);
  const [invoicesPage, setInvoicesPage] = useState(1);
  const [config, setConfig] = useState<AdminBillingConfigDto | null>(null);
  const [search, setSearchState] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<BillingInvoiceDto | null>(null);
  const mutation = useAsyncMutation();

  const load = useCallback(
    async (signal: AbortSignal) => {
      void externalReloadKey;
      setLoading(true);
      setLoadError(null);
      if (subView === 'payments') {
        const res = await listAdminPayments(
          {
            page: paymentsPage,
            limit: 15,
            search: debouncedSearch,
            ...(statusFilter ? { status: statusFilter } : {}),
          },
          { signal },
        );
        if (signal.aborted) return;
        setPayments(res.items);
        setPaymentsPagination(res.pagination);
      } else if (subView === 'config') {
        const nextConfig = await getAdminBillingConfig({ signal });
        if (!signal.aborted) setConfig(nextConfig);
      } else {
        const res = await listAdminInvoices(
          { page: invoicesPage, limit: 15, search: debouncedSearch },
          { signal },
        );
        if (signal.aborted) return;
        setInvoices(res.items);
        setInvoicesPagination(res.pagination);
      }
    },
    [subView, paymentsPage, statusFilter, invoicesPage, debouncedSearch, externalReloadKey],
  );

  useAbortableLoad({
    enabled,
    fallbackError: 'Unable to load billing records.',
    onError: setLoadError,
    onDone: useCallback(() => setLoading(false), []),
    load,
  });

  const setSearch = useCallback((value: string) => {
    setSearchState(value);
    setPaymentsPage(1);
    setInvoicesPage(1);
  }, []);
  const setStatusFilter = useCallback((value: PaymentStatus | '') => {
    setStatusFilterState(value);
    setPaymentsPage(1);
  }, []);

  const decidePayment = useCallback(
    (paymentId: string, input: { decision: 'APPROVE' | 'REJECT'; rejectionReason?: string }) => {
      const checked = validateWithSchema(AdminOfflinePaymentDecisionSchema, input);
      if (!checked.success) {
        mutation.setError(checked.message);
        return Promise.resolve(false);
      }
      return mutation.runMutation(async () => {
        const updated = await decideAdminOfflinePayment(paymentId, checked.data);
        setPayments((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
        mutation.setNotice(
          updated.status === 'SUCCEEDED'
            ? `Payment approved and receipt ${updated.receiptNumber ?? ''} issued.`
            : 'Offline payment rejected.',
        );
      }, 'Unable to process payment decision.');
    },
    [mutation],
  );

  const openInvoice = useCallback(
    (invoiceId: string) =>
      mutation.runMutation(async () => {
        setSelectedInvoice(await getBillingInvoice(invoiceId));
      }, 'Unable to load invoice.'),
    [mutation],
  );

  return {
    subView,
    setSubView,
    payments,
    paymentsPagination,
    paymentsPage,
    setPaymentsPage,
    statusFilter,
    setStatusFilter,
    invoices,
    invoicesPagination,
    invoicesPage,
    setInvoicesPage,
    config,
    search,
    setSearch,
    loading,
    loadError,
    busy: mutation.busy,
    error: mutation.error,
    notice: mutation.notice,
    clearError: () => mutation.setError(null),
    selectedInvoice,
    closeInvoice: () => setSelectedInvoice(null),
    decidePayment,
    openInvoice,
  };
}
