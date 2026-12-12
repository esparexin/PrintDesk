'use client';

import { useCallback, useEffect, useState } from 'react';
import { RequestOtpSchema, VerifyOtpSchema, type AuthSessionResponse } from '@printdesk/contracts';
import { requestOtp, verifyOtp } from '../lib/api/auth';
import { toUiErrorMessage } from '../lib/apiClient';

/**
 * Coordinates two-step email OTP login with cooldown countdown and shared validation.
 */
export function useOtpLogin(onAuthenticated: (session: AuthSessionResponse) => void) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (cooldownSeconds <= 0) {
      return;
    }
    const timer = window.setTimeout(() => {
      setCooldownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [cooldownSeconds]);

  const sendCode = useCallback(async () => {
    const parsed = RequestOtpSchema.safeParse({ email });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter a valid email address.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const response = await requestOtp(parsed.data);
      setStep('code');
      setCooldownSeconds(response.resendCooldownSeconds);
      setInfo(`Verification code sent to ${parsed.data.email}.`);
    } catch (err) {
      setError(toUiErrorMessage(err, 'Unable to send verification code.'));
    } finally {
      setSubmitting(false);
    }
  }, [email]);

  const verifyCode = useCallback(async () => {
    const parsed = VerifyOtpSchema.safeParse({ email, code });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter the 6-digit verification code.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const session = await verifyOtp(parsed.data);
      onAuthenticated(session);
    } catch (err) {
      setError(toUiErrorMessage(err, 'Verification failed.'));
    } finally {
      setSubmitting(false);
    }
  }, [email, code, onAuthenticated]);

  const changeEmail = useCallback(() => {
    setStep('email');
    setCode('');
    setError(null);
    setInfo(null);
  }, []);

  return {
    email,
    setEmail,
    code,
    setCode,
    step,
    cooldownSeconds,
    submitting,
    error,
    info,
    sendCode,
    verifyCode,
    changeEmail,
  };
}
