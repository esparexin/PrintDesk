import { AppShell } from './AppShell';
import { Panel } from './Panel';

export interface SkeletonLineProps {
  className?: string | undefined;
}

/** Accessible reduced-motion shimmer bar aligned to Studio Paper surfaces. */
export function SkeletonLine({ className = 'h-4 w-full' }: SkeletonLineProps) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-[var(--radius-sm)] bg-[var(--color-surface-subtle)] motion-safe:animate-pulse ${className}`}
    />
  );
}

export interface SkeletonCardProps {
  label: string;
  rows?: number | undefined;
}

/** Layout-matching card skeleton preventing layout shift during initial card loads. */
export function SkeletonCard({ label, rows = 4 }: SkeletonCardProps) {
  return (
    <Panel>
      <div role="status" aria-live="polite" aria-busy="true" className="flex flex-col gap-3">
        <span className="sr-only">{label}</span>
        <SkeletonLine className="h-6 w-2/5" />
        <SkeletonLine className="h-4 w-4/5" />
        <div className="flex flex-col gap-2.5 pt-2">
          {Array.from({ length: rows }, (_, i) => (
            <SkeletonLine key={i} className={i === rows - 1 ? 'h-10 w-1/2' : 'h-10 w-full'} />
          ))}
        </div>
      </div>
    </Panel>
  );
}

export interface SkeletonListProps {
  label: string;
  rows?: number | undefined;
}

/** Layout-matching table/list skeleton for initial queue, activity, and admin table loads. */
export function SkeletonList({ label, rows = 5 }: SkeletonListProps) {
  return (
    <Panel padding="none">
      <div role="status" aria-live="polite" aria-busy="true">
        <span className="sr-only">{label}</span>
        <div className="border-b border-[var(--color-border-subtle)] px-4 py-3">
          <SkeletonLine className="h-5 w-48" />
        </div>
        <div className="divide-y divide-[var(--color-border-subtle)]">
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="flex items-center justify-between gap-4 px-4 py-3">
              <div className="flex flex-1 flex-col gap-1.5">
                <SkeletonLine className="h-4 w-1/3" />
                <SkeletonLine className="h-3 w-1/2" />
              </div>
              <SkeletonLine className="h-6 w-20 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </Panel>
  );
}

export function WorkspaceRouteLoading() {
  return (
    <AppShell>
      <SkeletonList label="Loading PrintDesk workspace…" rows={5} />
    </AppShell>
  );
}

export function CustomerRouteLoading() {
  return (
    <AppShell footerVariant="customer">
      <div className="mx-auto w-full max-w-lg">
        <SkeletonCard label="Loading PrintDesk storefront…" rows={4} />
      </div>
    </AppShell>
  );
}
