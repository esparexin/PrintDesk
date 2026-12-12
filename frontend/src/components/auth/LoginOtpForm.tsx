'use client';

import type { FormEvent } from 'react';
import { OTP_POLICY } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';
import { StatusBanner } from '../ui/StatusBanner';

export interface LoginOtpFormProps {
  email: string;
  onEmailChange: (value: string) => void;
  code: string;
  onCodeChange: (value: string) => void;
  step: 'email' | 'code';
  cooldownSeconds: number;
  submitting: boolean;
  error: string | null;
  info: string | null;
  onSendCode: () => void;
  onVerifyCode: () => void;
  onResend: () => void;
  onChangeEmail: () => void;
}

/**
 * Two-step operator email OTP login form following accessible single-field OTP standards.
 */
export function LoginOtpForm(props: LoginOtpFormProps) {
  function handleEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    props.onSendCode();
  }

  function handleCodeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    props.onVerifyCode();
  }

  return (
    <div className="mx-auto w-full max-w-md rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-6">
      <h1 className="text-xl font-semibold tracking-tight text-[var(--color-text-primary)]">
        Operator sign in
      </h1>
      <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
        Enter your work email to receive a {OTP_POLICY.length}-digit verification code.
      </p>

      <div className="mt-4 flex flex-col gap-3">
        {props.error && <StatusBanner tone="error" message={props.error} />}
        {props.info && !props.error && <StatusBanner tone="info" message={props.info} />}
      </div>

      {props.step === 'email' ? (
        <form onSubmit={handleEmailSubmit} className="mt-5 flex flex-col gap-4" noValidate>
          <FormField
            id="operator-email"
            label="Work email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="owner@printshop.in"
            value={props.email}
            onChange={(e) => props.onEmailChange(e.target.value)}
            required
          />
          <Button type="submit" disabled={props.submitting}>
            {props.submitting ? 'Sending code...' : 'Send verification code'}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleCodeSubmit} className="mt-5 flex flex-col gap-4" noValidate>
          <FormField
            id="operator-otp"
            label="Verification code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\\d{6}"
            maxLength={OTP_POLICY.length}
            hint={`Expires in ${OTP_POLICY.expiryMinutes} minutes. Maximum ${OTP_POLICY.maxAttempts} attempts.`}
            placeholder="123456"
            value={props.code}
            onChange={(e) => props.onCodeChange(e.target.value)}
            required
          />
          <Button type="submit" disabled={props.submitting}>
            {props.submitting ? 'Verifying...' : 'Verify and continue'}
          </Button>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button
              variant="secondary"
              disabled={props.submitting || props.cooldownSeconds > 0}
              onClick={props.onResend}
            >
              {props.cooldownSeconds > 0 ? `Resend in ${props.cooldownSeconds}s` : 'Resend code'}
            </Button>
            <Button variant="secondary" disabled={props.submitting} onClick={props.onChangeEmail}>
              Change email
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
