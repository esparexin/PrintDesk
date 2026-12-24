'use client';

import { useSyncExternalStore } from 'react';
import { useRetryCountdown } from '../../hooks/useRetryCountdown';
import { resolveHttpErrorPresentation } from '../../lib/apiErrors';
import {
  getNetworkStatusSnapshot,
  getServerNetworkStatusSnapshot,
  subscribeNetworkStatus,
} from '../../lib/networkStore';
import { AUTH_NAV_ROUTES } from '../../lib/site/navigation';
import { Button, LinkButton } from './Button';
import { Panel } from './Panel';

const DEFAULT_AUTO_RETRY_SECONDS = 30;

export interface ErrorStatePanelProps {
  title: string;
  message: string;
  error?: unknown;
  onRetry?: (() => void) | undefined;
  retryLabel?: string | undefined;
  retryDisabled?: boolean | undefined;
  autoRetrySeconds?: number | undefined;
  homeHref?: string | undefined;
  loginHref?: string | undefined;
}

/**
 * Shared accessible recovery panel with simplified copy, bounded 30s auto-retry timer, and safe actions.
 */
export function ErrorStatePanel({
  title,
  message,
  error,
  onRetry,
  retryLabel = 'Try again',
  retryDisabled = false,
  autoRetrySeconds = DEFAULT_AUTO_RETRY_SECONDS,
  homeHref = '/',
  loginHref = AUTH_NAV_ROUTES.login,
}: ErrorStatePanelProps) {
  const presentation = error ? resolveHttpErrorPresentation(error, title, message) : null;
  const heading = presentation?.title ?? title;
  const bodyMessage = presentation?.message ?? message;
  const showRetry = Boolean(onRetry && (presentation ? presentation.retryable : true));
  const showSignIn = Boolean(presentation?.requiresAuth);
  const effectiveWait =
    autoRetrySeconds > 0
      ? presentation?.retryAfterSeconds
        ? Math.max(autoRetrySeconds, presentation.retryAfterSeconds)
        : autoRetrySeconds
      : 0;
  const autoRetryActive = Boolean(showRetry && !retryDisabled && !showSignIn && effectiveWait > 0);
  const { online } = useSyncExternalStore(
    subscribeNetworkStatus,
    getNetworkStatusSnapshot,
    getServerNetworkStatusSnapshot,
  );
  const timer = useRetryCountdown(autoRetryActive, effectiveWait, !online, onRetry);

  return (
    <Panel className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-lg font-semibold tracking-tight text-[var(--color-text-primary)] sm:text-xl">
          {heading}
        </h1>
        {presentation?.statusCode ? (
          <span className="text-xs font-medium text-[var(--color-text-secondary)]">
            HTTP {presentation.statusCode}
          </span>
        ) : null}
      </div>
      <p role="alert" className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
        {bodyMessage}
      </p>
      {autoRetryActive && (
        <p
          role="status"
          className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] px-3 py-2 text-xs text-[var(--color-text-secondary)] tabular-nums"
        >
          {!online
            ? 'Waiting for internet connection…'
            : timer.paused
              ? 'Auto-retry paused. Tap Try again to check now.'
              : `Retrying automatically in ${timer.secondsLeft}s`}
        </p>
      )}
      {presentation?.retryAfterSeconds ? (
        <p className="text-xs text-[var(--color-text-secondary)]">
          Suggested wait before retrying: {presentation.retryAfterSeconds}s.
        </p>
      ) : null}
      {presentation?.requestId ? (
        <p className="text-xs text-[var(--color-text-secondary)]">
          Reference: <code>{presentation.requestId}</code>
        </p>
      ) : null}
      <div className="flex flex-col gap-2.5 sm:flex-row">
        {showSignIn && (
          <LinkButton href={loginHref} variant="primary" className="w-full sm:w-auto">
            Sign in again
          </LinkButton>
        )}
        {showRetry && (
          <Button
            variant={showSignIn ? 'secondary' : 'primary'}
            onClick={timer.triggerNow}
            disabled={retryDisabled}
            className="w-full sm:w-auto"
          >
            {retryLabel}
          </Button>
        )}
        <LinkButton href={homeHref} variant="secondary" className="w-full sm:w-auto">
          Return home
        </LinkButton>
      </div>
    </Panel>
  );
}
