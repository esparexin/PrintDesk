'use client';

import { useRef, type FormEvent, type ReactNode } from 'react';
import { OTP_POLICY } from '@printdesk/contracts';
import type { OtpActionOutcome } from '../../hooks/useOtpLogin';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';
import { Panel } from '../ui/Panel';
import { StatusBanner } from '../ui/StatusBanner';

export interface LoginOtpFormProps {
  heading?: string;
  subtitle?: string;
  emailPlaceholder?: string | undefined;
  email: string;
  onEmailChange: (value: string) => void;
  code: string;
  onCodeChange: (value: string) => void;
  step: 'email' | 'code';
  cooldownSeconds: number;
  submitting: boolean;
  emailError: string | null;
  codeError: string | null;
  error: string | null;
  info: string | null;
  infoAction?: ReactNode | undefined;
  onSendCode: () => Promise<OtpActionOutcome>;
  onVerifyCode: () => Promise<OtpActionOutcome>;
  onResend: () => Promise<OtpActionOutcome>;
  onChangeEmail: () => void;
}

/**
 * Two-step operator email OTP login form with field-level errors and invalid-input focus.
 */
export function LoginOtpForm(props: LoginOtpFormProps) {
  const emailRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  async function handleEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const outcome = await props.onSendCode();
    if (outcome === 'field_error') {
      emailRef.current?.focus();
    }
  }

  async function handleCodeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const outcome = await props.onVerifyCode();
    if (outcome === 'field_error') {
      codeRef.current?.focus();
    }
  }

  return (
    <Panel className="mx-auto w-full max-w-md">
      <h1 className="text-xl font-semibold tracking-tight text-[var(--color-text-primary)]">
        {props.heading ?? 'Operator sign in'}
      </h1>
      <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
        {props.subtitle ??
          `Enter your work email to receive a ${OTP_POLICY.length}-digit verification code.`}
      </p>

      <div className="mt-4 flex flex-col gap-3">
        {props.error && <StatusBanner tone="error" message={props.error} />}
        {props.info && !props.error && (
          <StatusBanner tone="info" message={props.info} action={props.infoAction} />
        )}
      </div>

      {props.step === 'email' ? (
        <form
          onSubmit={(e) => void handleEmailSubmit(e)}
          className="mt-5 flex flex-col gap-4"
          noValidate
        >
          <FormField
            ref={emailRef}
            id="operator-email"
            name="email"
            label="Work email"
            type="email"
            inputMode="email"
            autoComplete="email"
            spellCheck={false}
            enterKeyHint="send"
            placeholder={props.emailPlaceholder ?? 'owner@printshop.in'}
            value={props.email}
            onChange={(e) => props.onEmailChange(e.target.value)}
            error={props.emailError}
            required
          />
          <Button type="submit" disabled={props.submitting}>
            {props.submitting ? 'Sending code...' : 'Send verification code'}
          </Button>
        </form>
      ) : (
        <form
          onSubmit={(e) => void handleCodeSubmit(e)}
          className="mt-5 flex flex-col gap-4"
          noValidate
        >
          <FormField
            ref={codeRef}
            id="operator-otp"
            name="code"
            label="Verification code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            spellCheck={false}
            enterKeyHint="done"
            pattern="\d{6}"
            maxLength={OTP_POLICY.length}
            hint={`Expires in ${OTP_POLICY.expiryMinutes} minutes. Maximum ${OTP_POLICY.maxAttempts} attempts.`}
            placeholder="123456"
            className="tabular-nums tracking-[0.2em]"
            value={props.code}
            onChange={(e) => props.onCodeChange(e.target.value)}
            error={props.codeError}
            required
          />
          <Button type="submit" disabled={props.submitting}>
            {props.submitting ? 'Verifying...' : 'Verify and continue'}
          </Button>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button
              variant="secondary"
              disabled={props.submitting || props.cooldownSeconds > 0}
              onClick={() => void props.onResend()}
            >
              {props.cooldownSeconds > 0 ? `Resend in ${props.cooldownSeconds}s` : 'Resend code'}
            </Button>
            <Button variant="secondary" disabled={props.submitting} onClick={props.onChangeEmail}>
              Change email
            </Button>
          </div>
        </form>
      )}
    </Panel>
  );
}
