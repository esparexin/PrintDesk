'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CreateOrderResponse } from '@printdesk/contracts';
import type { PresignedUploadTransport } from '../lib/api/orders';
import { executeCustomerOrderSubmission } from '../lib/submitCustomerOrder';
import {
  INITIAL_CUSTOMER_FORM_FIELDS,
  mergeFilesIntoQueue,
  omitFieldError,
  removeQueueItemById,
  revokeUploadQueueUrls,
  type ActiveUploadSession,
  type CustomerOrderFormFields,
  type CustomerOrderPhase,
  type UploadQueueItem,
} from '../lib/uploadQueueState';

export type { PresignedUploadTransport } from '../lib/api/orders';
export type { CustomerOrderPhase } from '../lib/uploadQueueState';

/**
 * Manages customer file selection, Zod field checks, upload recovery, and print order creation.
 */
export function useCustomerUploadOrder(shopSlug: string, transport?: PresignedUploadTransport) {
  const [form, setForm] = useState<CustomerOrderFormFields>(INITIAL_CUSTOMER_FORM_FIELDS);
  const [files, setFiles] = useState<UploadQueueItem[]>([]);
  const [phase, setPhase] = useState<CustomerOrderPhase>('idle');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<CreateOrderResponse | null>(null);

  const inFlightRef = useRef(false);
  const sessionRef = useRef<ActiveUploadSession | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const filesRef = useRef<UploadQueueItem[]>(files);

  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      revokeUploadQueueUrls(filesRef.current);
    },
    [],
  );

  const updateField = useCallback(
    <K extends keyof CustomerOrderFormFields>(key: K, value: CustomerOrderFormFields[K]) => {
      setForm((prev) => ({ ...prev, [key]: value }));
      setFieldErrors((prev) => omitFieldError(prev, key));
      if (key === 'customerName') setBannerMessage(null);
      sessionRef.current = null;
    },
    [],
  );

  const addFiles = useCallback((picked: readonly File[]) => {
    if (inFlightRef.current || picked.length === 0) return;
    const merged = mergeFilesIntoQueue(filesRef.current, picked);
    if (merged.addedCount > 0) {
      setFiles(merged.items);
      setFieldErrors((prev) => omitFieldError(prev, 'files'));
      sessionRef.current = null;
      setPhase((prev) => (prev === 'error' || prev === 'partial_failure' ? 'idle' : prev));
    }
    setBannerMessage(merged.message);
  }, []);

  const removeFile = useCallback((clientFileId: string) => {
    if (inFlightRef.current) return;
    setFiles((prev) => removeQueueItemById(prev, clientFileId));
    sessionRef.current = null;
    setBannerMessage(null);
  }, []);

  const submitOrder = useCallback(async () => {
    if (inFlightRef.current) return { valid: true };
    setFieldErrors({});
    setBannerMessage(null);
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
      onPhaseChange: setPhase,
      onSessionReady: (session) => {
        sessionRef.current = session;
      },
      onFileUpdate: (id, patch) =>
        setFiles((prev) => prev.map((it) => (it.clientFileId === id ? { ...it, ...patch } : it))),
    });

    inFlightRef.current = false;
    if (result.outcome === 'aborted') return { valid: true };
    if (result.outcome === 'validation_error') {
      setFieldErrors(result.fieldErrors);
      setBannerMessage(result.message);
      return { valid: false, firstErrorField: result.firstErrorField };
    }
    if (result.outcome === 'success') {
      setCreatedOrder(result.order);
      setPhase('success');
      return { valid: true };
    }
    setPhase(result.outcome === 'partial_failure' ? 'partial_failure' : 'error');
    setBannerMessage(result.message);
    return { valid: true };
  }, [form, shopSlug, transport]);

  const resetOrder = useCallback(() => {
    abortRef.current?.abort();
    inFlightRef.current = false;
    revokeUploadQueueUrls(filesRef.current);
    sessionRef.current = null;
    setFiles([]);
    setFieldErrors({});
    setBannerMessage(null);
    setCreatedOrder(null);
    setForm((prev) => ({ ...prev, printInstructions: '' }));
    setPhase('idle');
  }, []);

  const isBusy = phase === 'initializing' || phase === 'uploading' || phase === 'creating_order';
  return {
    form,
    files,
    phase,
    isBusy,
    fieldErrors,
    bannerMessage,
    createdOrder,
    updateField,
    addFiles,
    removeFile,
    submitOrder,
    resetOrder,
  };
}
