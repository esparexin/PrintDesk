import { resolveHttpErrorPresentation } from '../../lib/apiErrors';
import { AUTH_NAV_ROUTES } from '../../lib/site/navigation';
import { Button, LinkButton } from './Button';
import { Panel } from './Panel';
import { StatusBanner } from './StatusBanner';

export interface ErrorStatePanelProps {
  title: string;
  message: string;
  error?: unknown;
  onRetry?: (() => void) | undefined;
  retryLabel?: string | undefined;
  retryDisabled?: boolean | undefined;
  homeHref?: string | undefined;
  loginHref?: string | undefined;
}

/**
 * Shared accessible recovery panel displaying sanitized HTTP recovery states, Retry-After guidance, and safe actions.
 */
export function ErrorStatePanel({
  title,
  message,
  error,
  onRetry,
  retryLabel = 'Try again',
  retryDisabled = false,
  homeHref = '/',
  loginHref = AUTH_NAV_ROUTES.login,
}: ErrorStatePanelProps) {
  const presentation = error ? resolveHttpErrorPresentation(error, title, message) : null;
  const heading = presentation?.title ?? title;
  const bodyMessage = presentation?.message ?? message;
  const showRetry = Boolean(onRetry && (presentation ? presentation.retryable : true));
  const showSignIn = Boolean(presentation?.requiresAuth);

  return (
    <Panel className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--color-text-primary)]">
          {heading}
        </h1>
        {presentation?.statusCode ? (
          <span className="text-xs font-medium text-[var(--color-text-secondary)]">
            HTTP {presentation.statusCode}
          </span>
        ) : null}
      </div>
      <StatusBanner tone="error" message={bodyMessage} />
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
      <div className="flex flex-wrap gap-3">
        {showSignIn && (
          <LinkButton href={loginHref} variant="primary">
            Sign in again
          </LinkButton>
        )}
        {showRetry && (
          <Button
            variant={showSignIn ? 'secondary' : 'primary'}
            onClick={onRetry}
            disabled={retryDisabled}
          >
            {retryLabel}
          </Button>
        )}
        <LinkButton href={homeHref} variant="secondary">
          Return home
        </LinkButton>
      </div>
    </Panel>
  );
}
