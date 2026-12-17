'use client';

import { useCallback, useState } from 'react';
import {
  UpdateSiteLegalSettingsSchema,
  type AdminSiteLegalDto,
  type PublicSiteLegalDto,
  type UpdateSiteLegalSettingsInput,
} from '@printdesk/contracts';
import { getAdminSiteLegal, getPublicSiteLegal, updateAdminSiteLegal } from '../lib/api/siteLegal';
import { validateWithSchema } from '../lib/validation';
import { useAbortableLoad, useAsyncMutation } from './useAsyncMutation';

/** Loads public contact, privacy, and terms settings for informational pages. */
export function usePublicSiteLegal() {
  const [settings, setSettings] = useState<PublicSiteLegalDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (signal: AbortSignal) => {
    setLoading(true);
    setError(null);
    setSettings(await getPublicSiteLegal({ signal }));
  }, []);
  const onDone = useCallback(() => setLoading(false), []);

  useAbortableLoad({
    enabled: true,
    fallbackError: 'Unable to load support and legal details.',
    onError: setError,
    onDone,
    load,
  });

  return { settings, loading, error };
}

/** Coordinates Super Admin drafting and publishing of contact, privacy, and terms settings. */
export function useAdminSiteLegal(enabled: boolean) {
  const [settings, setSettings] = useState<AdminSiteLegalDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const mutation = useAsyncMutation();

  const load = useCallback(async (signal: AbortSignal) => {
    setLoading(true);
    setLoadError(null);
    setSettings(await getAdminSiteLegal({ signal }));
  }, []);
  const onDone = useCallback(() => setLoading(false), []);

  useAbortableLoad({
    enabled,
    fallbackError: 'Unable to load site & legal settings.',
    onError: setLoadError,
    onDone,
    load,
  });

  const saveSettings = useCallback(
    async (rawInput: UpdateSiteLegalSettingsInput) => {
      const checked = validateWithSchema(UpdateSiteLegalSettingsSchema, rawInput);
      if (!checked.success) {
        mutation.setFieldErrors(checked.fieldErrors);
        mutation.setError(checked.message);
        return false;
      }
      mutation.setFieldErrors({});
      return mutation.runMutation(async () => {
        const updated = await updateAdminSiteLegal(checked.data);
        setSettings(updated);
        mutation.setNotice(
          updated.published
            ? 'Contact, Privacy Policy, and Terms & Conditions published publicly.'
            : 'Draft saved privately without publishing.',
        );
      }, 'Unable to save site & legal settings.');
    },
    [mutation],
  );

  return {
    settings,
    loading,
    loadError,
    busy: mutation.busy,
    error: mutation.error,
    notice: mutation.notice,
    fieldErrors: mutation.fieldErrors,
    clearFieldError: mutation.clearFieldError,
    saveSettings,
  };
}
