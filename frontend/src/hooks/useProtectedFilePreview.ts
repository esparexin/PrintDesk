'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  isDirectBrowserPreviewSupported,
  isOrderFileNativePrintable,
  type OperatorOrderFileDto,
} from '@printdesk/contracts';
import {
  loadSinglePrintableEntry,
  printSingleLoadedEntry,
  revokeLoadedPrintUrls,
  type LoadedPrintFileEntry,
} from '../lib/print/printWorkspaceState';

/** Fetches an authorized order file into memory, manages modal focus, and runs centralized native print. */
export function useProtectedFilePreview(
  shopId: string,
  orderId: string,
  file: OperatorOrderFileDto | null,
  expired: boolean,
) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const printingRef = useRef(false);
  const activeKey = file && !expired ? `${shopId}:${orderId}:${file.id}` : '';
  const canPreview = Boolean(file && !expired && isDirectBrowserPreviewSupported(file.mimeType));
  const canPrint = Boolean(file && isOrderFileNativePrintable(file, expired));

  const [loaded, setLoaded] = useState<{ key: string; entry: LoadedPrintFileEntry | null }>({
    key: '',
    entry: null,
  });
  const [printState, setPrintState] = useState<{
    key: string;
    printing: boolean;
    error: string | null;
  }>({ key: '', printing: false, error: null });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!file) {
      if (dialog.open) dialog.close();
      openerRef.current?.focus();
      openerRef.current = null;
      return;
    }
    openerRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) dialog.showModal();
  }, [file]);

  useEffect(() => {
    if (!file || !canPreview) return;
    const ctrl = new AbortController();
    let loadedEntry: LoadedPrintFileEntry | null = null;
    void loadSinglePrintableEntry(shopId, orderId, file, ctrl.signal).then((entry) => {
      if (ctrl.signal.aborted) {
        revokeLoadedPrintUrls([entry]);
        return;
      }
      loadedEntry = entry;
      setLoaded({ key: activeKey, entry });
    });
    return () => {
      ctrl.abort();
      if (loadedEntry) revokeLoadedPrintUrls([loadedEntry]);
    };
  }, [activeKey, canPreview, file, orderId, shopId]);

  const entry = loaded.key === activeKey ? loaded.entry : null;
  const printing = printState.key === activeKey && printState.printing;
  const printError = printState.key === activeKey ? printState.error : null;

  const triggerPrint = useCallback(async () => {
    if (!entry || !canPrint || printingRef.current) return;
    printingRef.current = true;
    setPrintState({ key: activeKey, printing: true, error: null });
    try {
      const res = await printSingleLoadedEntry(entry, expired);
      setPrintState({ key: activeKey, printing: false, error: res.errorMessage });
    } finally {
      printingRef.current = false;
      setPrintState((prev) =>
        prev.key === activeKey && prev.printing ? { ...prev, printing: false } : prev,
      );
    }
  }, [activeKey, canPrint, entry, expired]);

  return {
    dialogRef,
    canPreview,
    canPrint,
    objectUrl: entry?.status === 'ready' ? entry.objectUrl : null,
    errorMsg: entry?.error ?? null,
    printing,
    printError,
    triggerPrint,
  };
}
