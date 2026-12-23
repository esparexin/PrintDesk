'use client';

import { canAccessPlatformConsole } from '@printdesk/contracts';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { useAuthSession } from '../../hooks/useAuthSession';
import { useOtpLogin } from '../../hooks/useOtpLogin';
import { resolveSessionPlatformAccess } from '../../lib/adminUserFormatting';
import { AUTH_NAV_ROUTES } from '../../lib/site/navigation';
import { AppShell } from '../ui/AppShell';
import { Button, LinkButton } from '../ui/Button';
import { Panel } from '../ui/Panel';
import { StatusBanner } from '../ui/StatusBanner';
import { LoginOtpForm } from './LoginOtpForm';

export interface OtpAuthScreenProps {
  heading: string;
  subtitle: string;
  redirectTo?: string;
  requireSuperAdmin?: boolean;
  emailPlaceholder?: string;
}

/**
 * Shared passwordless email OTP authentication screen for /login, /register, and /admin/login.
 */
export function OtpAuthScreen({
  heading,
  subtitle,
  redirectTo = AUTH_NAV_ROUTES.dashboard,
  requireSuperAdmin = false,
  emailPlaceholder,
}: OtpAuthScreenProps) {
  const router = useRouter();
  const navigatedRef = useRef(false);
  const {
    session,
    loading: sessionLoading,
    error: sessionError,
    errorKind,
    refreshSession,
    logout,
  } = useAuthSession({ background: true });
  const hasAdminAccess = canAccessPlatformConsole(resolveSessionPlatformAccess(session));
  const otp = useOtpLogin((nextSession) => {
    if (!requireSuperAdmin || canAccessPlatformConsole(resolveSessionPlatformAccess(nextSession))) {
      navigatedRef.current = true;
      router.replace(redirectTo);
    }
  });

  useEffect(() => {
    if (!session?.authenticated) {
      navigatedRef.current = false;
      return;
    }
    if (
      !navigatedRef.current &&
      (!requireSuperAdmin || hasAdminAccess) &&
      !otp.submitting &&
      otp.step === 'email'
    ) {
      navigatedRef.current = true;
      router.replace(redirectTo);
    }
  }, [session, redirectTo, requireSuperAdmin, hasAdminAccess, otp.submitting, otp.step, router]);

  const unauthorizedAdminSession = Boolean(
    requireSuperAdmin && session?.authenticated && !hasAdminAccess,
  );
  const visibleSessionError =
    !otp.info && otp.step === 'email' && errorKind === 'unauthorized' ? sessionError : null;
  const showWarmupNotice =
    !otp.info &&
    !otp.error &&
    otp.step === 'email' &&
    (errorKind === 'service_unavailable' || errorKind === 'network' || errorKind === 'timeout');
  const warmupInfo = showWarmupNotice
    ? 'Account service may still be starting up. You can still request a code or retry.'
    : null;
  const warmupAction = showWarmupNotice ? (
    <Button
      variant="secondary"
      size="sm"
      disabled={sessionLoading}
      onClick={() => void refreshSession()}
    >
      {sessionLoading ? 'Retrying...' : 'Retry'}
    </Button>
  ) : undefined;

  return (
    <AppShell
      userEmail={unauthorizedAdminSession ? (session?.user?.email ?? null) : null}
      onLogout={() => void logout()}
    >
      {unauthorizedAdminSession ? (
        <Panel className="mx-auto flex w-full max-w-md flex-col gap-4">
          <h1 className="text-xl font-semibold tracking-tight text-[var(--color-text-primary)]">
            Platform Admin access required
          </h1>
          <StatusBanner
            tone="error"
            message={`Signed in as ${session?.user?.email ?? 'this account'}, which does not have Platform Admin permission.`}
          />
          <div className="flex flex-wrap gap-2.5">
            <Button variant="primary" onClick={() => void logout()}>
              Sign out to switch account
            </Button>
            <LinkButton href={AUTH_NAV_ROUTES.dashboard} variant="secondary">
              Go to Operator Dashboard
            </LinkButton>
          </div>
        </Panel>
      ) : (
        <LoginOtpForm
          heading={heading}
          subtitle={subtitle}
          emailPlaceholder={emailPlaceholder}
          email={otp.email}
          onEmailChange={otp.setEmail}
          code={otp.code}
          onCodeChange={otp.setCode}
          step={otp.step}
          cooldownSeconds={otp.cooldownSeconds}
          submitting={otp.submitting}
          emailError={otp.emailError}
          codeError={otp.codeError}
          error={otp.error ?? visibleSessionError}
          info={otp.info ?? warmupInfo}
          infoAction={otp.info ? undefined : warmupAction}
          onSendCode={otp.sendCode}
          onVerifyCode={otp.verifyCode}
          onResend={otp.sendCode}
          onChangeEmail={otp.changeEmail}
        />
      )}
    </AppShell>
  );
}
