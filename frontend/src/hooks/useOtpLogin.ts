'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { RequestOtpSchema, VerifyOtpSchema, type AuthSessionResponse } from '@printdesk/contracts';
import { requestOtp, verifyOtp } from '../lib/api/auth';
import { toUiErrorMessage } from '../lib/apiClient';
import { commitAuthSession, setAuthSessionError } from '../lib/sessionStore';
import { validateWithSchema } from '../lib/validation';

export type OtpActionOutcome = 'ok' | 'field_error' | 'api_error';

/**
 * Coordinates two-step email OTP login with duplicate-submit guards, field validation, and cooldown timers.
 */
export function useOtpLogin(onAuthenticated: (session: AuthSessionResponse) => void) {
  const [email, setEmailState] = useState('');
  const [code, setCodeState] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setTimeout(() => {
      setCooldownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [cooldownSeconds]);

  const setEmail = useCallback((value: string) => {
    setEmailState(value);
    setEmailError(null);
    setError(null);
  }, []);

  const setCode = useCallback((value: string) => {
    setCodeState(value);
    setCodeError(null);
    setError(null);
  }, []);

  const sendCode = useCallback(async (): Promise<OtpActionOutcome> => {
    if (inFlightRef.current) return 'api_error';
    const validated = validateWithSchema(
      RequestOtpSchema,
      { email },
      'Enter a valid work email address.',
    );
    if (!validated.success) {
      setEmailError(validated.fieldErrors['email'] ?? validated.message);
      setError(null);
      return 'field_error';
    }

    inFlightRef.current = true;
    setSubmitting(true);
    setEmailError(null);
    setError(null);
    setAuthSessionError(null);
    try {
      const response = await requestOtp(validated.data);
      setStep('code');
      setCooldownSeconds(response.resendCooldownSeconds);
      setInfo(`Verification code sent to ${validated.data.email}.`);
      return 'ok';
    } catch (err) {
      setError(toUiErrorMessage(err, 'Unable to send verification code.'));
      return 'api_error';
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  }, [email]);

  const verifyCode = useCallback(async (): Promise<OtpActionOutcome> => {
    if (inFlightRef.current) return 'api_error';
    const validated = validateWithSchema(
      VerifyOtpSchema,
      { email, code },
      'Enter the 6-digit verification code.',
    );
    if (!validated.success) {
      setCodeError(validated.fieldErrors['code'] ?? validated.message);
      setError(null);
      return 'field_error';
    }

    inFlightRef.current = true;
    setSubmitting(true);
    setCodeError(null);
    setError(null);
    setAuthSessionError(null);
    let succeeded = false;
    try {
      const session = await verifyOtp(validated.data);
      commitAuthSession(session);
      onAuthenticated(session);
      succeeded = true;
      return 'ok';
    } catch (err) {
      setError(toUiErrorMessage(err, 'Verification failed.'));
      return 'api_error';
    } finally {
      if (!succeeded) {
        inFlightRef.current = false;
        setSubmitting(false);
      }
    }
  }, [email, code, onAuthenticated]);

  const changeEmail = useCallback(() => {
    setStep('email');
    setCodeState('');
    setCodeError(null);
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
    emailError,
    codeError,
    error,
    info,
    sendCode,
    verifyCode,
    changeEmail,
  };
}
