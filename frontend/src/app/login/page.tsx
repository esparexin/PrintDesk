'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { LoginOtpForm } from '../../components/auth/LoginOtpForm';
import { AppShell } from '../../components/ui/AppShell';
import { LoadingState } from '../../components/ui/LoadingState';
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
        <div className="mx-auto w-full max-w-md">
          <LoadingState message="Checking active session..." />
        </div>
      ) : (
        <LoginOtpForm
          email={otp.email}
          onEmailChange={otp.setEmail}
          code={otp.code}
          onCodeChange={otp.setCode}
          step={otp.step}
          cooldownSeconds={otp.cooldownSeconds}
          submitting={otp.submitting}
          emailError={otp.emailError}
          codeError={otp.codeError}
          error={otp.error}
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
