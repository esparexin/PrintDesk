'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PresignedUploadTransport } from '../lib/api/orders';
import { executeCustomerOrderSubmission } from '../lib/submitCustomerOrder';
import * as q from '../lib/uploadQueueState';
import * as uiState from '../lib/uploadUiState';

export type { PresignedUploadTransport } from '../lib/api/orders';

/** Manages customer file selection, Zod checks, byte progress, cancellation, and retry recovery. */
export function useCustomerUploadOrder(shopSlug: string, transport?: PresignedUploadTransport) {
  const [form, setForm] = useState<q.CustomerOrderFormFields>(q.INITIAL_CUSTOMER_FORM_FIELDS);
  const [files, setFiles] = useState<q.UploadQueueItem[]>([]);
  const [ui, setUi] = useState<uiState.UploadUiFeedback>(uiState.INITIAL_UPLOAD_FEEDBACK);

  const inFlightRef = useRef(false);
  const sessionRef = useRef<q.ActiveUploadSession | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const filesRef = useRef<q.UploadQueueItem[]>(files);

  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  useEffect(() => {
    const onOffline = () =>
      !inFlightRef.current &&
      setUi((p) => ({ ...p, bannerMessage: 'You are offline. Reconnect when ready to send.' }));
    const onOnline = () =>
      setUi((p) => (p.bannerMessage?.includes('offline') ? { ...p, bannerMessage: null } : p));
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      abortRef.current?.abort();
      q.revokeUploadQueueUrls(filesRef.current);
    };
  }, []);

  const updateField = useCallback(
    <K extends keyof q.CustomerOrderFormFields>(key: K, value: q.CustomerOrderFormFields[K]) => {
      setForm((prev) => ({ ...prev, [key]: value }));
      sessionRef.current = null;
      setUi((p) => ({
        ...p,
        fieldErrors: q.omitFieldError(p.fieldErrors, key),
        bannerMessage: key === 'expiryHours' ? p.bannerMessage : null,
      }));
    },
    [],
  );

  const addFiles = useCallback((picked: readonly File[]): number => {
    if (inFlightRef.current || picked.length === 0) return 0;
    const merged = q.mergeFilesIntoQueue(filesRef.current, picked);
    if (merged.addedCount > 0) {
      setFiles(merged.items);
      sessionRef.current = null;
      setUi((p) => ({
        ...p,
        phase: 'ready',
        failureKind: null,
        fieldErrors: q.omitFieldError(p.fieldErrors, 'files'),
        bannerMessage: merged.message,
      }));
    } else {
      setUi((p) => ({ ...p, bannerMessage: merged.message }));
    }
    return merged.addedCount;
  }, []);

  const removeFile = useCallback((clientFileId: string) => {
    if (inFlightRef.current) return;
    const next = q.removeQueueItemById(filesRef.current, clientFileId);
    setFiles(next);
    sessionRef.current = null;
    setUi((p) => ({
      ...p,
      phase: next.length ? 'ready' : 'empty',
      failureKind: null,
      bannerMessage: null,
    }));
  }, []);

  const cancelSubmission = useCallback(() => {
    if (inFlightRef.current) abortRef.current?.abort();
  }, []);

  const submitOrder = useCallback(async () => {
    if (inFlightRef.current) return { valid: true };
    setUi((p) => ({ ...p, fieldErrors: {}, bannerMessage: null, failureKind: null }));
    inFlightRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    const result = await executeCustomerOrderSubmission({
      shopSlug,
      ...form,
      items: filesRef.current,
      activeSession: sessionRef.current,
      signal: controller.signal,
      transport,
      onPhaseChange: (phase) => setUi((p) => ({ ...p, phase })),
      onSessionReady: (s) => {
        sessionRef.current = s;
      },
      onSessionExpired: () => {
        sessionRef.current = null;
        setFiles((prev) => uiState.resetExpiredQueueItems(prev));
      },
      onFileUpdate: (id, patch) => setFiles((prev) => q.patchQueueItem(prev, id, patch)),
    });
    inFlightRef.current = false;
    setUi(uiState.mapSubmissionResultToFeedback(result, filesRef.current.length > 0));
    return result.outcome === 'validation_error'
      ? { valid: false, firstErrorField: result.firstErrorField }
      : { valid: true };
  }, [form, shopSlug, transport]);

  const resetOrder = useCallback(() => {
    abortRef.current?.abort();
    inFlightRef.current = false;
    q.revokeUploadQueueUrls(filesRef.current);
    sessionRef.current = null;
    setFiles([]);
    setUi(uiState.INITIAL_UPLOAD_FEEDBACK);
    setForm((prev) => ({ ...prev, printInstructions: '', downloadAuthorized: false }));
  }, []);

  return {
    form,
    files,
    ...ui,
    bannerTone:
      ui.phase === 'error' || ui.phase === 'partial_failure'
        ? ('error' as const)
        : ('info' as const),
    isBusy: uiState.isBusyUploadPhase(ui.phase),
    transferSummary: useMemo(() => uiState.computeOverallTransferProgress(files), [files]),
    updateField,
    addFiles,
    removeFile,
    cancelSubmission,
    submitOrder,
    resetOrder,
  };
}
