import type { ReactNode } from 'react';
import { Panel } from './Panel';

export interface EmptyStateProps {
  title?: string | undefined;
  description: string;
  action?: ReactNode | undefined;
  bordered?: boolean | undefined;
  className?: string | undefined;
}

/**
 * Consistent empty state block supporting standalone panel or inline container rendering.
 */
export function EmptyState({
  title,
  description,
  action,
  bordered = true,
  className = '',
}: EmptyStateProps) {
  const body = (
    <div className={`flex flex-col gap-2 text-sm text-[var(--color-text-secondary)] ${className}`}>
      {title && <p className="font-semibold text-[var(--color-text-primary)]">{title}</p>}
      <p>{description}</p>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );

  return bordered ? <Panel>{body}</Panel> : body;
}
