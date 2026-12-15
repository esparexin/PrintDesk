'use client';

import { useCallback, useMemo, useState } from 'react';
import type {
  AcceptedLegalDocumentInput,
  LegalAgreementStatusResponse,
  UserRole,
} from '@printdesk/contracts';
import { acceptLegalAgreements, getLegalAgreementStatus } from '../lib/api/legalAgreements';
import { useAbortableLoad, useAsyncMutation } from './useAsyncMutation';

export interface UseLegalAgreementsOptions {
  shopId?: string | null | undefined;
  role?: UserRole | undefined;
  enabled?: boolean | undefined;
}

/** Loads required versioned legal agreements and handles explicit clickwrap acceptance. */
export function useLegalAgreements({
  shopId = null,
  role,
  enabled = true,
}: UseLegalAgreementsOptions) {
  const [status, setStatus] = useState<LegalAgreementStatusResponse | null>(null);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [loadError, setLoadError] = useState<string | null>(null);
  const mutation = useAsyncMutation();

  const query = useMemo(
    () => ({ ...(shopId ? { shopId } : {}), ...(role ? { role } : {}) }),
    [role, shopId],
  );
  const load = useCallback(
    async (signal: AbortSignal) => {
      setLoading(true);
      setLoadError(null);
      const next = await getLegalAgreementStatus(query, { signal });
      if (!signal.aborted) setStatus(next);
    },
    [query],
  );
  const onDone = useCallback(() => setLoading(false), []);

  useAbortableLoad({
    enabled: Boolean(enabled),
    fallbackError: 'Unable to load agreement status.',
    onError: setLoadError,
    onDone,
    load,
  });

  const acceptAllRequired = useCallback(async () => {
    if (!status) return false;
    return mutation.runMutation(async () => {
      const updated = await acceptLegalAgreements({
        ...(shopId ? { shopId } : {}),
        role: status.role,
        documents: status.requiredDocuments.map((doc) => ({
          key: doc.key,
          version: doc.version,
          contentHash: doc.contentHash,
        })),
      });
      setStatus(updated);
    }, 'Unable to record agreement acceptance.');
  }, [mutation, shopId, status]);

  const acceptedInput = useMemo<AcceptedLegalDocumentInput[] | undefined>(() => {
    if (!status || status.requiredDocuments.length === 0) return undefined;
    return status.requiredDocuments.map((doc) => ({
      key: doc.key,
      version: doc.version,
      contentHash: doc.contentHash,
    }));
  }, [status]);

  return {
    status,
    loading,
    loadError,
    busy: mutation.busy,
    error: mutation.error ?? loadError,
    acceptAllRequired,
    acceptedInput,
  };
}
