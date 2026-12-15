'use client';

import { ShopSwitcher } from '../../components/shop/ShopSwitcher';
import { ShopWorkspaceView } from '../../components/shop/ShopWorkspaceView';
import { AppShell } from '../../components/ui/AppShell';
import { Button, LinkButton } from '../../components/ui/Button';
import { LoadingState } from '../../components/ui/LoadingState';
import { Panel } from '../../components/ui/Panel';
import { useAuthSession } from '../../hooks/useAuthSession';
import { useOperatorNavigation } from '../../hooks/useOperatorNavigation';
import { getUnavailableSessionTitle } from '../../lib/apiErrors';

export default function DashboardPage() {
  const auth = useAuthSession();
  const navigation = useOperatorNavigation(auth.session);

  if (auth.loading && !auth.session) {
    return (
      <AppShell>
        <LoadingState message="Loading operator workspace..." />
      </AppShell>
    );
  }

  if (auth.backendUnavailable && !auth.session) {
    return (
      <AppShell>
        <Panel className="mx-auto flex max-w-md flex-col gap-4">
          <h1 className="text-lg font-semibold text-[var(--color-text-primary)]">
            {getUnavailableSessionTitle(auth.errorKind)}
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            {auth.error ?? 'Account service is temporarily unavailable. Please try again shortly.'}
          </p>
          <div>
            <Button onClick={() => void auth.refreshSession()} variant="secondary">
              Try again
            </Button>
          </div>
        </Panel>
      </AppShell>
    );
  }

  if (!auth.session?.authenticated || !auth.session.user) {
    return (
      <AppShell>
        <Panel className="mx-auto flex max-w-md flex-col gap-4">
          <h1 className="text-lg font-semibold text-[var(--color-text-primary)]">
            Sign in required
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Authenticate with your operator email to access your PrintDesk shop dashboard.
          </p>
          <div>
            <LinkButton href="/login" variant="primary">
              Go to sign in
            </LinkButton>
          </div>
        </Panel>
      </AppShell>
    );
  }

  const activeShopId = auth.session.activeShopId ?? navigation.activeMembership?.shopId ?? null;

  return (
    <AppShell
      contentWidth="wide"
      userEmail={auth.session.user.email}
      headerActions={
        <ShopSwitcher
          memberships={auth.session.memberships}
          activeShopId={activeShopId}
          onSelectShop={(id) => void auth.switchShop(id)}
        />
      }
      onOpenAccount={() => navigation.selectMenu('account')}
      onOpenHelp={() => navigation.selectMenu('help')}
      onLogout={() => void auth.logout()}
    >
      <ShopWorkspaceView
        session={auth.session}
        authError={auth.error}
        navigation={navigation}
        onRefreshSession={() => void auth.refreshSession()}
      />
    </AppShell>
  );
}
