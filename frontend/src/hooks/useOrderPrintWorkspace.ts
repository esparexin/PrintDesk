'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { OperatorOrderDetailDto, PrintPreferences } from '@printdesk/contracts';
import {
  classifySelectedPrintFiles,
  deriveInitialPrintPreferences,
  validatePrintPreferences,
} from '../lib/print/printPreferences';
import * as pState from '../lib/print/printWorkspaceState';

export interface UseOrderPrintWorkspaceOptions {
  shopId: string;
  order: OperatorOrderDetailDto;
  selectedFileIds: readonly string[];
  orderExpired: boolean;
}

/** Loads authorized print blobs into temporary memory URLs, runs native print, and revokes on cleanup. */
export function useOrderPrintWorkspace({
  shopId,
  order,
  selectedFileIds,
  orderExpired,
}: UseOrderPrintWorkspaceOptions) {
  const targetFiles = useMemo(
    () =>
      order.shopId === shopId
        ? pState.filterPrintableOrderFiles(order.files, selectedFileIds, orderExpired)
        : [],
    [order.files, order.shopId, orderExpired, selectedFileIds, shopId],
  );
  const [prefs, setPrefs] = useState<PrintPreferences>(() =>
    deriveInitialPrintPreferences(order.printInstructions),
  );
  const [entries, setEntries] = useState<pState.LoadedPrintFileEntry[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [explicitPhase, setExplicitPhase] = useState<pState.PrintWorkspacePhase | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const urlsRef = useRef<pState.LoadedPrintFileEntry[]>([]);
  const seqRef = useRef(0);
  const printingRef = useRef(false);
  const pdfIframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    const seq = ++seqRef.current;
    const ctrl = new AbortController();
    pState.revokeLoadedPrintUrls(urlsRef.current);
    urlsRef.current = [];
    if (orderExpired || targetFiles.length === 0) return () => ctrl.abort();

    void (async () => {
      setEntries(
        targetFiles.map((file) => ({ file, status: 'loading', objectUrl: null, error: null })),
      );
      setExplicitPhase(null);
      setActionMessage(null);
      const loaded: pState.LoadedPrintFileEntry[] = [];
      for (const file of targetFiles) {
        if (ctrl.signal.aborted || seqRef.current !== seq) break;
        loaded.push(await pState.loadSinglePrintableEntry(shopId, order.id, file, ctrl.signal));
      }
      if (ctrl.signal.aborted || seqRef.current !== seq) {
        pState.revokeLoadedPrintUrls(loaded);
        return;
      }
      urlsRef.current = loaded;
      setEntries(loaded);
      setActiveIndex(0);
    })();
    return () => {
      ctrl.abort();
      pState.revokeLoadedPrintUrls(urlsRef.current);
      urlsRef.current = [];
    };
  }, [order.id, orderExpired, reloadNonce, shopId, targetFiles]);

  const effectiveEntries = useMemo(() => (orderExpired ? [] : entries), [entries, orderExpired]);
  const classification = useMemo(() => classifySelectedPrintFiles(targetFiles), [targetFiles]);
  const phase = pState.derivePrintWorkspacePhase(effectiveEntries, orderExpired, explicitPhase);
  const clampedIndex = Math.min(activeIndex, Math.max(0, effectiveEntries.length - 1));
  const activeEntry = effectiveEntries[clampedIndex] ?? null;

  const triggerNativePrint = useCallback(async () => {
    if (printingRef.current || orderExpired || phase === 'loading') return;
    printingRef.current = true;
    setExplicitPhase('launching_print');
    setActionMessage(null);
    try {
      const outcome = await pState.dispatchNativePrintJob({
        allImagesOnly: classification.allImagesOnly,
        entries: effectiveEntries,
        activeEntry,
        pdfIframe: pdfIframeRef.current,
        prefs,
      });
      if (outcome === 'invoked') {
        setExplicitPhase('awaiting_confirmation');
        setActionMessage(
          'Native print dialog opened. Confirm actual print output below or retry if cancelled.',
        );
      } else {
        setExplicitPhase('error');
        setActionMessage(
          'Browser could not open inline print dialog. Use Open PDF in tab or tap Retry Print.',
        );
      }
    } finally {
      printingRef.current = false;
    }
  }, [activeEntry, classification.allImagesOnly, effectiveEntries, orderExpired, phase, prefs]);

  return {
    prefs,
    entries: effectiveEntries,
    activeEntry,
    activeIndex: clampedIndex,
    setActiveIndex,
    classification,
    phase,
    actionMessage,
    pdfIframeRef,
    triggerNativePrint,
    updatePrefs: useCallback(
      (p: Partial<PrintPreferences>) =>
        setPrefs((prev) => validatePrintPreferences({ ...prev, ...p })),
      [],
    ),
    markPreviewDecodeFailed: useCallback((id: string) => {
      setEntries((prev) =>
        prev.map((e) =>
          e.file.id === id
            ? { ...e, status: 'unsupported', error: 'Browser cannot decode this image format.' }
            : e,
        ),
      );
    }, []),
    retryLoad: useCallback(() => setReloadNonce((n) => n + 1), []),
    markCancelled: useCallback(() => {
      setExplicitPhase('cancelled');
      setActionMessage('Printing paused. Tap Retry Print when ready.');
    }, []),
  };
}
