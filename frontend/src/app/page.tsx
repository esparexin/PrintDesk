import Link from 'next/link';
import { AppShell } from '../components/ui/AppShell';

export default function HomePage() {
  return (
    <AppShell>
      <div className="mx-auto flex max-w-2xl flex-col gap-5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-6 sm:p-8">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-text-primary)]">
            PrintDesk
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Browser-based printing workspace for local print shops. Sign in as a shop owner or
            operator to configure your storefront and counter QR code.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center justify-center rounded-md bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-[var(--color-accent-foreground)] hover:bg-[var(--color-accent-hover)]"
          >
            Operator sign in
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 items-center justify-center rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 py-2 text-sm font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-muted)]"
          >
            Open dashboard
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
