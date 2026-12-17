'use client';

import { getUnavailableSessionTitle, type UiErrorKind } from '../../lib/apiErrors';
import { ApiClientError } from '../../lib/apiClient';
import { MarketingShell } from '../marketing/MarketingShell';
import { AppShell } from './AppShell';
import { ErrorStatePanel } from './ErrorStatePanel';
import { LoadingState } from './LoadingState';

export interface RouteErrorFallbackProps {
  error: Error & { digest?: string };
  reset: () => void;
  shell?: 'marketing' | 'workspace' | 'customer';
  loginHref?: string;
}

/**
 * Shared Next.js App Router error boundary fallback that sanitizes unexpected runtime errors
 * while preserving safe, actionable ApiClientError recovery controls.
 */
export function RouteErrorFallback({
  error,
  reset,
  shell = 'marketing',
  loginHref,
}: RouteErrorFallbackProps) {
  const safeError = error instanceof ApiClientError ? error : { digest: error.digest };
  const panel = (
    <div className="mx-auto w-full max-w-lg px-4 py-6 sm:px-6 sm:py-10">
      <ErrorStatePanel
        title="Unable to load this page"
        message="Something unexpected happened while loading this view. Please try again."
        error={safeError}
        onRetry={reset}
        loginHref={loginHref}
      />
    </div>
  );

  if (shell === 'marketing') {
    return <MarketingShell>{panel}</MarketingShell>;
  }
  return <AppShell footerVariant={shell}>{panel}</AppShell>;
}

/** Renders shared session-checking loader or unavailable-session recovery screen inside AppShell. */
export function renderSessionPendingOrUnavailable(
  auth: {
    session: unknown;
    loading: boolean;
    backendUnavailable: boolean;
    errorKind: UiErrorKind | null;
    error: string | null;
    errorDetail: unknown;
    refreshSession: () => Promise<void>;
  },
  options: { loadingMessage: string; defaultTitle?: string; loginHref?: string },
) {
  if (auth.loading && !auth.session) {
    return (
      <AppShell>
        <LoadingState message={options.loadingMessage} />
      </AppShell>
    );
  }
  if (auth.backendUnavailable && !auth.session) {
    return (
      <AppShell>
        <div className="mx-auto max-w-md">
          <ErrorStatePanel
            title={getUnavailableSessionTitle(auth.errorKind, options.defaultTitle)}
            message={auth.error ?? 'Service is temporarily unavailable. Please try again shortly.'}
            error={auth.errorDetail}
            loginHref={options.loginHref}
            onRetry={() => void auth.refreshSession()}
          />
        </div>
      </AppShell>
    );
  }
  return null;
}

export function MarketingErrorBoundary(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteErrorFallback {...props} shell="marketing" />;
}

export function WorkspaceErrorBoundary(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteErrorFallback {...props} shell="workspace" />;
}

export function CustomerErrorBoundary(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteErrorFallback {...props} shell="customer" />;
}
