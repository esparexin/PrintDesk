'use client';

import Link from 'next/link';
import { ShopWorkspaceView } from '../../components/shop/ShopWorkspaceView';
import { AppShell } from '../../components/ui/AppShell';
import { useAuthSession } from '../../hooks/useAuthSession';

export default function DashboardPage() {
  const auth = useAuthSession();

  if (auth.loading) {
    return (
      <AppShell>
        <p className="text-sm text-[var(--color-text-secondary)]">Loading workspace...</p>
      </AppShell>
    );
  }

  if (!auth.session?.authenticated || !auth.session.user) {
    return (
      <AppShell>
        <div className="mx-auto flex max-w-md flex-col gap-4 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-6">
          <h1 className="text-lg font-semibold">Sign in required</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Authenticate with your operator email to access your PrintDesk shop dashboard.
          </p>
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center justify-center rounded-md bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-[var(--color-accent-foreground)]"
          >
            Go to sign in
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell userEmail={auth.session.user.email} onLogout={() => void auth.logout()}>
      <ShopWorkspaceView
        session={auth.session}
        authError={auth.error}
        onRefreshSession={auth.refreshSession}
        onSwitchShop={auth.switchShop}
      />
    </AppShell>
  );
}
