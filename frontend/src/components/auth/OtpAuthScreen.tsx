'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuthSession } from '../../hooks/useAuthSession';
import { useOtpLogin } from '../../hooks/useOtpLogin';
import { AUTH_NAV_ROUTES } from '../../lib/site/navigation';
import { AppShell } from '../ui/AppShell';
import { LoadingState } from '../ui/LoadingState';
import { LoginOtpForm } from './LoginOtpForm';

export interface OtpAuthScreenProps {
  heading: string;
  subtitle: string;
}

/**
 * Shared passwordless email OTP authentication screen for /login and /register.
 */
export function OtpAuthScreen({ heading, subtitle }: OtpAuthScreenProps) {
  const router = useRouter();
  const { session, loading, error: sessionError } = useAuthSession();
  const otp = useOtpLogin(() => {
    router.push(AUTH_NAV_ROUTES.dashboard);
  });

  useEffect(() => {
    if (!loading && session?.authenticated) {
      router.replace(AUTH_NAV_ROUTES.dashboard);
    }
  }, [loading, session, router]);

  return (
    <AppShell>
      {loading ? (
        <div className="mx-auto w-full max-w-md">
          <LoadingState message="Checking active session..." />
        </div>
      ) : (
        <LoginOtpForm
          heading={heading}
          subtitle={subtitle}
          email={otp.email}
          onEmailChange={otp.setEmail}
          code={otp.code}
          onCodeChange={otp.setCode}
          step={otp.step}
          cooldownSeconds={otp.cooldownSeconds}
          submitting={otp.submitting}
          emailError={otp.emailError}
          codeError={otp.codeError}
          error={otp.error ?? sessionError}
          info={otp.info}
          onSendCode={otp.sendCode}
          onVerifyCode={otp.verifyCode}
          onResend={otp.sendCode}
          onChangeEmail={otp.changeEmail}
        />
      )}
    </AppShell>
  );
}
