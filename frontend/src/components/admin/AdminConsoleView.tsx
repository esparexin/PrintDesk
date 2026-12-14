'use client';

import type { AuthSessionResponse } from '@printdesk/contracts';
import { useAdminConsole, type AdminTabKey } from '../../hooks/useAdminConsole';
import { useAdminMutations } from '../../hooks/useAdminPlanMutations';
import { AUTH_NAV_ROUTES } from '../../lib/site/navigation';
import { AppShell } from '../ui/AppShell';
import { Button, LinkButton } from '../ui/Button';
import { LoadingState } from '../ui/LoadingState';
import { StatusBanner } from '../ui/StatusBanner';
import { TabList, type TabOption } from '../ui/TabList';
import { AdminActivityPanel } from './AdminActivityPanel';
import { AdminBillingPanel } from './AdminBillingPanel';
import { AdminOverviewPanel } from './AdminOverviewPanel';
import { AdminPlansPanel } from './AdminPlansPanel';
import { AdminShopsPanel } from './AdminShopsPanel';
import { AdminSiteLegalPanel } from './AdminSiteLegalPanel';
import { AdminSubscriptionsPanel } from './AdminSubscriptionsPanel';

export interface AdminConsoleViewProps {
  session: AuthSessionResponse;
  onLogout: () => Promise<void>;
}

const ADMIN_TABS: readonly TabOption<AdminTabKey>[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'shops', label: 'Shops' },
  { value: 'plans', label: 'Plans' },
  { value: 'subscriptions', label: 'Subscriptions' },
  { value: 'payments', label: 'Payments' },
  { value: 'siteLegal', label: 'Site & Legal' },
  { value: 'activity', label: 'Activity' },
];

/**
 * Top-level authenticated Super Admin workspace orchestrating overview, shops, plans, and audits.
 */
export function AdminConsoleView({ session, onLogout }: AdminConsoleViewProps) {
  const admin = useAdminConsole(true);
  const mutations = useAdminMutations({
    setShops: admin.setShops,
    setPlans: admin.setPlans,
    setSubscriptions: admin.setSubscriptions,
  });

  const bannerError = mutations.error ?? admin.loadError;

  return (
    <AppShell
      userEmail={session.user?.email ?? null}
      footerVariant="workspace"
      contentWidth="wide"
      onLogout={() => void onLogout()}
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--color-text-primary)]">
              Super Admin Console
            </h1>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Platform governance, shop oversight, dynamic plans, and subscription limits.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <LinkButton href={AUTH_NAV_ROUTES.dashboard} variant="secondary" size="sm">
              Operator Workspace
            </LinkButton>
            <Button
              variant="secondary"
              size="sm"
              disabled={admin.loading || mutations.busy}
              onClick={admin.refresh}
            >
              Refresh
            </Button>
          </div>
        </div>
        <TabList
          label="Super Admin sections"
          items={ADMIN_TABS}
          value={admin.tab}
          onChange={admin.setTab}
          scrollable
        />
        {bannerError && <StatusBanner tone="error" message={bannerError} />}
        {mutations.notice && !bannerError && (
          <StatusBanner tone="success" message={mutations.notice} />
        )}
        {admin.loading ? (
          <LoadingState message="Loading Super Admin data..." />
        ) : (
          <div role="tabpanel" aria-label={admin.tab}>
            {admin.tab === 'overview' && (
              <AdminOverviewPanel summary={admin.dashboard} onNavigateTab={admin.setTab} />
            )}
            {admin.tab === 'shops' && (
              <AdminShopsPanel
                shops={admin.shops}
                pagination={admin.shopsPagination}
                search={admin.shopSearch}
                busy={mutations.busy}
                onSearchChange={admin.setShopSearch}
                onPageChange={admin.setShopsPage}
                onToggleShop={(s) => mutations.toggleShopStatus(s, 'isActive')}
                onToggleOwner={(s) => mutations.toggleShopStatus(s, 'ownerActive')}
              />
            )}
            {admin.tab === 'plans' && (
              <AdminPlansPanel
                plans={admin.plans}
                busy={mutations.busy}
                onCreatePlan={mutations.createPlan}
                onUpdatePlan={mutations.updatePlan}
                onPublishPlan={mutations.publishPlan}
                onArchivePlan={mutations.archivePlan}
              />
            )}
            {admin.tab === 'subscriptions' && (
              <AdminSubscriptionsPanel
                subscriptions={admin.subscriptions}
                plans={admin.plans}
                pagination={admin.subsPagination}
                search={admin.subsSearch}
                busy={mutations.busy}
                onSearchChange={admin.setSubsSearch}
                onPageChange={admin.setSubsPage}
                onUpdateSubscription={mutations.updateOwnerSubscription}
              />
            )}
            {admin.tab === 'payments' && <AdminBillingPanel />}
            {admin.tab === 'siteLegal' && <AdminSiteLegalPanel />}
            {admin.tab === 'activity' && (
              <AdminActivityPanel
                items={admin.activity}
                pagination={admin.activityPagination}
                search={admin.activitySearch}
                onSearchChange={admin.setActivitySearch}
                onPageChange={admin.setActivityPage}
              />
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
