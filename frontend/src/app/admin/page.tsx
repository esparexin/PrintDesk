'use client';

import { canAccessPlatformConsole } from '@printdesk/contracts';
import { AdminConsoleView } from '../../components/admin/AdminConsoleView';
import { AppShell } from '../../components/ui/AppShell';
import { Button, LinkButton } from '../../components/ui/Button';
import { Panel } from '../../components/ui/Panel';
import { renderSessionPendingOrUnavailable } from '../../components/ui/RouteErrorFallback';
import { StatusBanner } from '../../components/ui/StatusBanner';
import { useAuthSession } from '../../hooks/useAuthSession';
import { resolveSessionPlatformAccess } from '../../lib/adminUserFormatting';
import { AUTH_NAV_ROUTES } from '../../lib/site/navigation';

export default function AdminConsolePage() {
  const auth = useAuthSession();
  const pendingOrError = renderSessionPendingOrUnavailable(auth, {
    loadingMessage: 'Checking Platform Admin session...',
    defaultTitle: 'Admin service unavailable',
    loginHref: AUTH_NAV_ROUTES.adminLogin,
  });
  if (pendingOrError) return pendingOrError;

  const user = auth.session?.authenticated ? auth.session.user : null;
  const hasAdminAccess = canAccessPlatformConsole(resolveSessionPlatformAccess(auth.session));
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
            tone={user ? 'error' : auth.error ? 'warning' : 'info'}
            message={
              user
                ? `Account ${user.email} does not have Platform Admin access.`
                : (auth.error ??
                  'Authenticate with an authorized admin email to open the platform console.')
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
                Go to Platform Admin sign in
              </LinkButton>
            )}
          </div>
        </Panel>
      </AppShell>
    );
  }

  return <AdminConsoleView session={auth.session} onLogout={auth.logout} />;
}
