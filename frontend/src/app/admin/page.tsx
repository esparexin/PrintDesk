'use client';

import { canAccessAdminConsole } from '@printdesk/contracts';
import { AdminConsoleView } from '../../components/admin/AdminConsoleView';
import { AppShell } from '../../components/ui/AppShell';
import { Button, LinkButton } from '../../components/ui/Button';
import { ErrorStatePanel } from '../../components/ui/ErrorStatePanel';
import { LoadingState } from '../../components/ui/LoadingState';
import { Panel } from '../../components/ui/Panel';
import { StatusBanner } from '../../components/ui/StatusBanner';
import { useAuthSession } from '../../hooks/useAuthSession';
import { resolveSessionAdminRole } from '../../lib/adminUserFormatting';
import { getUnavailableSessionTitle } from '../../lib/apiErrors';
import { AUTH_NAV_ROUTES } from '../../lib/site/navigation';

export default function AdminConsolePage() {
  const auth = useAuthSession();

  if (auth.loading && !auth.session) {
    return (
      <AppShell>
        <LoadingState message="Checking Super Admin session..." />
      </AppShell>
    );
  }

  if (auth.backendUnavailable && !auth.session) {
    return (
      <AppShell>
        <div className="mx-auto max-w-md">
          <ErrorStatePanel
            title={getUnavailableSessionTitle(auth.errorKind, 'Admin service unavailable')}
            message={auth.error ?? 'Service is temporarily unavailable. Please try again shortly.'}
            onRetry={() => void auth.refreshSession()}
          />
        </div>
      </AppShell>
    );
  }

  const user = auth.session?.authenticated ? auth.session.user : null;
  const hasAdminAccess = canAccessAdminConsole(resolveSessionAdminRole(auth.session));
  if (!auth.session || !user || !hasAdminAccess) {
    return (
      <AppShell
        userEmail={user?.email ?? null}
        {...(user ? { onLogout: () => void auth.logout() } : {})}
      >
        <Panel className="mx-auto flex max-w-md flex-col gap-4">
          <h1 className="text-lg font-semibold text-[var(--color-text-primary)]">
            {user ? 'Admin access required' : 'Admin sign in required'}
          </h1>
          <StatusBanner
            tone={user ? 'error' : 'info'}
            message={
              user
                ? `Account ${user.email} does not have Platform Admin access.`
                : 'Authenticate with an authorized admin email to open the platform console.'
            }
          />
          <div className="flex flex-wrap gap-2">
            {user ? (
              <>
                <LinkButton href={AUTH_NAV_ROUTES.dashboard} variant="secondary">
                  Operator Dashboard
                </LinkButton>
                <Button variant="primary" onClick={() => void auth.logout()}>
                  Sign out
                </Button>
              </>
            ) : (
              <LinkButton href={AUTH_NAV_ROUTES.adminLogin} variant="primary">
                Go to Super Admin sign in
              </LinkButton>
            )}
          </div>
        </Panel>
      </AppShell>
    );
  }

  return <AdminConsoleView session={auth.session} onLogout={auth.logout} />;
}
