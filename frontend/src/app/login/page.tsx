'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { LoginOtpForm } from '../../components/auth/LoginOtpForm';
import { AppShell } from '../../components/ui/AppShell';
import { useAuthSession } from '../../hooks/useAuthSession';
import { useOtpLogin } from '../../hooks/useOtpLogin';

export default function LoginPage() {
  const router = useRouter();
  const { session, loading } = useAuthSession();
  const otp = useOtpLogin(() => {
    router.push('/dashboard');
  });

  useEffect(() => {
    if (!loading && session?.authenticated) {
      router.replace('/dashboard');
    }
  }, [loading, session, router]);

  return (
    <AppShell>
      {loading ? (
        <p className="text-center text-sm text-[var(--color-text-secondary)]">
          Checking session...
        </p>
      ) : (
        <LoginOtpForm
          email={otp.email}
          onEmailChange={otp.setEmail}
          code={otp.code}
          onCodeChange={otp.setCode}
          step={otp.step}
          cooldownSeconds={otp.cooldownSeconds}
          submitting={otp.submitting}
          error={otp.error}
          info={otp.info}
          onSendCode={() => void otp.sendCode()}
          onVerifyCode={() => void otp.verifyCode()}
          onResend={() => void otp.sendCode()}
          onChangeEmail={otp.changeEmail}
        />
      )}
    </AppShell>
  );
}
