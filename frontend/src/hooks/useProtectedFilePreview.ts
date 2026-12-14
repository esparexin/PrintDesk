'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  isOrderFileEditable,
  isOrderFileNativePrintable,
  isOrderFileOpenable,
  resolveOrderFileCapabilities,
  type DownloadAuthorizationActor,
  type OperatorOrderDetailDto,
  type OperatorOrderFileDto,
} from '@printdesk/contracts';
import {
  loadSinglePrintableEntry,
  printSingleLoadedEntry,
  revokeLoadedPrintUrls,
  type LoadedPrintFileEntry,
} from '../lib/print/printWorkspaceState';

export interface UseProtectedFilePreviewInput {
  shopId: string;
  orderId: string;
  order?:
    | Pick<OperatorOrderDetailDto, 'downloadAuthorized' | 'expiresAt' | 'storageCleanupStatus'>
    | undefined;
  file: OperatorOrderFileDto | null;
  expired: boolean;
  nowMs?: number | undefined;
  downloadActor?: DownloadAuthorizationActor | undefined;
}

/** Fetches an authorized order file into memory, reconciles live access, and runs centralized native print. */
export function useProtectedFilePreview({
  shopId,
  orderId,
  order,
  file,
  expired,
  nowMs,
  downloadActor,
}: UseProtectedFilePreviewInput) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const printingRef = useRef(false);
  const capabilities = file
    ? order
      ? resolveOrderFileCapabilities({ order, file, actor: downloadActor, nowMs })
      : {
          canOpen: isOrderFileOpenable(file, expired),
          canEdit: isOrderFileEditable(file, expired),
          canDownload: false,
          canPrint: isOrderFileNativePrintable(file, expired),
        }
    : { canOpen: false, canEdit: false, canDownload: false, canPrint: false };

  const canPreview = capabilities.canOpen;
  const canPrint = capabilities.canPrint;
  const activeKey = file && canPreview ? `${shopId}:${orderId}:${file.id}` : '';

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
      openerRef.current?.focus({ preventScroll: true });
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

  const entry = activeKey && loaded.key === activeKey ? loaded.entry : null;
  const printing = Boolean(activeKey) && printState.key === activeKey && printState.printing;
  const printError = activeKey && printState.key === activeKey ? printState.error : null;

  const triggerPrint = useCallback(async () => {
    if (!entry || !canPrint || printingRef.current) return;
    printingRef.current = true;
    setPrintState({ key: activeKey, printing: true, error: null });
    try {
      const res = await printSingleLoadedEntry(entry, expired || !canPrint);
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
    capabilities,
    canPreview,
    canPrint,
    objectUrl: entry?.status === 'ready' ? entry.objectUrl : null,
    errorMsg: entry?.error ?? null,
    printing,
    printError,
    triggerPrint,
  };
}
