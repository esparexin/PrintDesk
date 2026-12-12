import { Button, LinkButton } from './Button';
import { Panel } from './Panel';
import { StatusBanner } from './StatusBanner';

export interface ErrorStatePanelProps {
  title: string;
  message: string;
  onRetry: () => void;
}

/**
 * Shared accessible recovery panel for unavailable public storefronts or tracking views.
 */
export function ErrorStatePanel({ title, message, onRetry }: ErrorStatePanelProps) {
  return (
    <Panel className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold tracking-tight text-[var(--color-text-primary)]">
        {title}
      </h1>
      <StatusBanner tone="error" message={message} />
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" onClick={onRetry}>
          Try again
        </Button>
        <LinkButton href="/" variant="secondary">
          Return home
        </LinkButton>
      </div>
    </Panel>
  );
}
