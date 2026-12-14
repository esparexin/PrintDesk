'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { OperatorOrderDetailDto } from '@printdesk/contracts';
import { executeDirectOrderPrint } from '../lib/print/printWorkspaceState';

/** Triggers direct native browser printing for selected order files without an intermediate preview page. */
export function useDirectOrderPrint(
  shopId: string,
  order: OperatorOrderDetailDto | null,
  selectedFileIds: readonly string[],
  orderExpired: boolean,
) {
  const selectionKey = `${shopId}:${order?.id ?? ''}:${selectedFileIds.join(',')}`;
  const [state, setState] = useState<{
    key: string;
    printing: boolean;
    error: string | null;
  }>({ key: '', printing: false, error: null });
  const abortRef = useRef<AbortController | null>(null);
  const printingRef = useRef(false);
  const orderId = order?.id ?? null;

  useEffect(() => {
    const prev = abortRef.current;
    abortRef.current = null;
    printingRef.current = false;
    prev?.abort();
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
      printingRef.current = false;
    };
  }, [orderId, shopId]);

  const printing = state.key === selectionKey && state.printing;
  const printError = state.key === selectionKey ? state.error : null;

  const triggerPrintSelected = useCallback(async () => {
    if (!order || order.shopId !== shopId || printingRef.current || orderExpired) return;
    printingRef.current = true;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const activeKey = `${shopId}:${order.id}:${selectedFileIds.join(',')}`;
    setState({ key: activeKey, printing: true, error: null });
    try {
      const result = await executeDirectOrderPrint({
        shopId,
        orderId: order.id,
        files: order.files,
        selectedFileIds,
        orderExpired,
        signal: ctrl.signal,
      });
      if (!ctrl.signal.aborted) {
        setState({ key: activeKey, printing: false, error: result.errorMessage });
      }
    } finally {
      if (abortRef.current === ctrl) abortRef.current = null;
      printingRef.current = false;
      setState((prev) =>
        prev.key === activeKey && prev.printing ? { ...prev, printing: false } : prev,
      );
    }
  }, [order, orderExpired, selectedFileIds, shopId]);

  return { printing, printError, triggerPrintSelected };
}
