'use client';

import { useCallback, useState } from 'react';
import {
  ConfirmEmailChangeSchema,
  DeleteAccountSchema,
  RequestEmailChangeSchema,
  UpdateProfileSchema,
  type RequestEmailChangeResponse,
} from '@printdesk/contracts';
import {
  confirmEmailChange,
  deleteUserAccount,
  requestEmailChange,
  updateAccountProfile,
} from '../lib/api/account';
import { commitAuthSession, updateAuthUserInSession } from '../lib/sessionStore';
import { validateWithSchema } from '../lib/validation';
import { useActiveSessions } from './useActiveSessions';
import { useAsyncMutation } from './useAsyncMutation';

/**
 * Coordinates profile updates, dual-OTP email changes, and multi-device session controls.
 */
export function useAccountSettings() {
  const {
    busy,
    error,
    notice,
    fieldErrors,
    setError,
    setNotice,
    setFieldErrors,
    clearFieldError,
    runMutation,
  } = useAsyncMutation();
  const [pendingChange, setPendingChange] = useState<RequestEmailChangeResponse | null>(null);
  const sessionState = useActiveSessions({ runMutation, onError: setError, onNotice: setNotice });

  const submitSchema = useCallback(
    <T>(
      schema: Parameters<typeof validateWithSchema<T>>[0],
      raw: unknown,
      run: (v: T) => Promise<void>,
      err: string,
    ) => {
      const check = validateWithSchema(schema, raw);
      if (!check.success) {
        setFieldErrors(check.fieldErrors);
        return Promise.resolve(false);
      }
      setFieldErrors({});
      return runMutation(() => run(check.data), err);
    },
    [runMutation, setFieldErrors],
  );

  return {
    ...sessionState,
    busy,
    error,
    notice,
    fieldErrors,
    pendingChange,
    clearError: () => setError(null),
    clearFieldError,
    cancelEmailChange: () => {
      setPendingChange(null);
      setFieldErrors({});
      setError(null);
      setNotice(null);
    },
    saveProfile: (name: string) =>
      submitSchema(
        UpdateProfileSchema,
        { name },
        async (data) => {
          updateAuthUserInSession(await updateAccountProfile(data));
          setNotice('Display name updated.');
        },
        'Unable to update display name.',
      ),
    startEmailChange: (newEmail: string) =>
      submitSchema(
        RequestEmailChangeSchema,
        { newEmail },
        async (data) => {
          setPendingChange(await requestEmailChange(data));
          setNotice('Verification codes sent to your current and new email addresses.');
        },
        'Unable to start email change.',
      ),
    finishEmailChange: (input: {
      newEmail: string;
      currentEmailCode: string;
      newEmailCode: string;
    }) =>
      submitSchema(
        ConfirmEmailChangeSchema,
        input,
        async (data) => {
          commitAuthSession(await confirmEmailChange(data));
          setPendingChange(null);
          setNotice('Email address updated and other devices signed out.');
          sessionState.refreshSessions();
        },
        'Unable to confirm email change.',
      ),
    deleteAccount: (confirmEmail: string) =>
      submitSchema(
        DeleteAccountSchema,
        { confirmEmail },
        async (data) => {
          await deleteUserAccount(data);
          commitAuthSession({
            authenticated: false,
            user: null,
            activeShopId: null,
            memberships: [],
            csrfToken: null,
            isSuperAdmin: false,
          });
        },
        'Unable to delete account.',
      ),
  };
}
