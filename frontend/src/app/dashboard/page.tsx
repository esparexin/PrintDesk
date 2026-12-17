'use client';

import { ShopSwitcher } from '../../components/shop/ShopSwitcher';
import { ShopWorkspaceView } from '../../components/shop/ShopWorkspaceView';
import { AppShell } from '../../components/ui/AppShell';
import { LinkButton } from '../../components/ui/Button';
import { Panel } from '../../components/ui/Panel';
import { renderSessionPendingOrUnavailable } from '../../components/ui/RouteErrorFallback';
import { StatusBanner } from '../../components/ui/StatusBanner';
import { useAuthSession } from '../../hooks/useAuthSession';
import { useOperatorNavigation } from '../../hooks/useOperatorNavigation';
import { AUTH_NAV_ROUTES } from '../../lib/site/navigation';

export default function DashboardPage() {
  const auth = useAuthSession();
  const navigation = useOperatorNavigation(auth.session);
  const pendingOrError = renderSessionPendingOrUnavailable(auth, {
    loadingMessage: 'Loading operator workspace...',
  });
  if (pendingOrError) return pendingOrError;

  if (!auth.session?.authenticated || !auth.session.user) {
    return (
      <AppShell>
        <Panel className="mx-auto flex max-w-md flex-col gap-4">
          <h1 className="text-lg font-semibold text-[var(--color-text-primary)]">
            Sign in required
          </h1>
          {auth.error && <StatusBanner tone="warning" message={auth.error} />}
          <p className="text-sm text-[var(--color-text-secondary)]">
            Authenticate with your operator email to access your PrintDesk shop dashboard.
          </p>
          <div>
            <LinkButton href={AUTH_NAV_ROUTES.login} variant="primary">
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
