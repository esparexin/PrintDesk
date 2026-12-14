'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { OperatorOrderDetailDto } from '@printdesk/contracts';
import { executeDirectOrderPrint } from '../lib/print/printWorkspaceState';

/** Triggers direct native browser printing for selected or individual order files without an intermediate preview page. */
export function useDirectOrderPrint(
  shopId: string,
  order: OperatorOrderDetailDto | null,
  selectedFileIds: readonly string[],
  orderExpired: boolean,
) {
  const orderKey = `${shopId}:${order?.id ?? ''}`;
  const [state, setState] = useState<{
    key: string;
    target: string | null;
    printing: boolean;
    error: string | null;
  }>({ key: '', target: null, printing: false, error: null });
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

  const sameOrder = state.key === orderKey;
  const printing = sameOrder && state.printing && state.target === 'selected';
  const printingFileId =
    sameOrder && state.printing && state.target && state.target !== 'selected'
      ? state.target
      : null;
  const printError = sameOrder ? state.error : null;

  const runDirectPrint = useCallback(
    async (targetIds: readonly string[], targetLabel: string) => {
      if (!order || order.shopId !== shopId || printingRef.current || orderExpired) return;
      printingRef.current = true;
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      const activeKey = `${shopId}:${order.id}`;
      setState({ key: activeKey, target: targetLabel, printing: true, error: null });
      try {
        const result = await executeDirectOrderPrint({
          shopId,
          orderId: order.id,
          files: order.files,
          selectedFileIds: targetIds,
          orderExpired,
          signal: ctrl.signal,
        });
        if (!ctrl.signal.aborted) {
          setState({
            key: activeKey,
            target: targetLabel,
            printing: false,
            error: result.errorMessage,
          });
        }
      } finally {
        if (abortRef.current === ctrl) abortRef.current = null;
        printingRef.current = false;
        setState((prev) =>
          prev.key === activeKey && prev.printing ? { ...prev, printing: false } : prev,
        );
      }
    },
    [order, orderExpired, shopId],
  );

  const triggerPrintSelected = useCallback(
    () => runDirectPrint(selectedFileIds, 'selected'),
    [runDirectPrint, selectedFileIds],
  );

  const triggerPrintFile = useCallback(
    (fileId: string) => runDirectPrint([fileId], fileId),
    [runDirectPrint],
  );

  return { printing, printingFileId, printError, triggerPrintSelected, triggerPrintFile };
}
