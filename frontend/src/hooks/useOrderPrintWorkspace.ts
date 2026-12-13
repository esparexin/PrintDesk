'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { OperatorOrderDetailDto } from '@printdesk/contracts';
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
  const [entries, setEntries] = useState<pState.LoadedPrintFileEntry[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [explicitPhase, setExplicitPhase] = useState<pState.PrintWorkspacePhase | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [pdfLoadedUrls, setPdfLoadedUrls] = useState<Record<string, true>>({});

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
      setPdfLoadedUrls({});
    })();
    return () => {
      ctrl.abort();
      pState.revokeLoadedPrintUrls(urlsRef.current);
      urlsRef.current = [];
    };
  }, [order.id, orderExpired, reloadNonce, shopId, targetFiles]);

  const effectiveEntries = useMemo(() => (orderExpired ? [] : entries), [entries, orderExpired]);
  const classification = useMemo(
    () => pState.classifySelectedPrintFiles(targetFiles),
    [targetFiles],
  );
  const phase = pState.derivePrintWorkspacePhase(effectiveEntries, orderExpired, explicitPhase);
  const clampedIndex = Math.min(activeIndex, Math.max(0, effectiveEntries.length - 1));
  const activeEntry = effectiveEntries[clampedIndex] ?? null;

  const triggerNativePrint = useCallback(async () => {
    if (printingRef.current || orderExpired || phase === 'loading') return;
    if (!classification.allImagesOnly && activeEntry?.status !== 'ready') return;
    printingRef.current = true;
    setExplicitPhase('launching_print');
    setActionMessage(null);
    try {
      const outcome = await pState.dispatchNativePrintJob({
        allImagesOnly: classification.allImagesOnly,
        entries: effectiveEntries,
        activeEntry,
        pdfIframe: pdfIframeRef.current,
        pdfIframeLoaded: Boolean(activeEntry?.objectUrl && pdfLoadedUrls[activeEntry.objectUrl]),
      });
      const fb = pState.resolvePrintOutcomeFeedback(outcome);
      setExplicitPhase(fb.phase);
      setActionMessage(fb.message);
    } finally {
      printingRef.current = false;
    }
  }, [
    activeEntry,
    classification.allImagesOnly,
    effectiveEntries,
    orderExpired,
    pdfLoadedUrls,
    phase,
  ]);

  return {
    entries: effectiveEntries,
    activeEntry,
    activeIndex: clampedIndex,
    setActiveIndex: useCallback((idx: number) => {
      setActiveIndex(idx);
      setExplicitPhase(null);
      setActionMessage(null);
    }, []),
    markPdfIframeLoaded: useCallback(
      (url: string) => setPdfLoadedUrls((m) => (m[url] ? m : { ...m, [url]: true })),
      [],
    ),
    classification,
    phase,
    actionMessage,
    pdfIframeRef,
    triggerNativePrint,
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
  };
}
