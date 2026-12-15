'use client';

import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';
import type { AuthSessionResponse } from '@printdesk/contracts';
import { useAdminConsole, type AdminTabKey } from '../../hooks/useAdminConsole';
import { useAdminMutations } from '../../hooks/useAdminPlanMutations';
import { AppShell } from '../ui/AppShell';
import { Button } from '../ui/Button';
import { LoadingState } from '../ui/LoadingState';
import { StatusBanner } from '../ui/StatusBanner';
import { TabList, type TabOption } from '../ui/TabList';
import { AdminOverviewPanel } from './AdminOverviewPanel';

const tabLoading = () => <LoadingState message="Loading Super Admin data..." />;
const lazyTab = <P extends object>(loader: () => Promise<ComponentType<P>>) =>
  dynamic(loader, { loading: tabLoading });
const LazyShops = lazyTab(() => import('./AdminShopsPanel').then((m) => m.AdminShopsPanel));
const LazyPlans = lazyTab(() => import('./AdminPlansWorkspace').then((m) => m.AdminPlansWorkspace));
const LazyBilling = lazyTab(() => import('./AdminBillingPanel').then((m) => m.AdminBillingPanel));
const LazyProfile = lazyTab(() =>
  import('./AdminProfileWorkspace').then((m) => m.AdminProfileWorkspace),
);
const LazyActivity = lazyTab(() =>
  import('./AdminActivityPanel').then((m) => m.AdminActivityPanel),
);

export interface AdminConsoleViewProps {
  session: AuthSessionResponse;
  onLogout: () => Promise<void>;
}

const ADMIN_TABS: readonly TabOption<AdminTabKey>[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'shops', label: 'Shops' },
  { value: 'plans', label: 'Plans' },
  { value: 'payments', label: 'Payments' },
  { value: 'profile', label: 'Profile' },
  { value: 'activity', label: 'Activity' },
];

/**
 * Top-level authenticated Super Admin workspace orchestrating overview, shops, plans, and audits.
 */
export function AdminConsoleView({ session, onLogout }: AdminConsoleViewProps) {
  const admin = useAdminConsole(true);
  const mutations = useAdminMutations({
    setShops: admin.shopsList.setItems,
    setPlans: admin.setPlans,
    setSubscriptions: admin.subsList.setItems,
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
          <Button
            variant="secondary"
            size="sm"
            disabled={admin.loading || mutations.busy}
            onClick={admin.refresh}
          >
            {admin.loading && admin.hasTabData ? 'Refreshing...' : 'Refresh'}
          </Button>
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
        {admin.loading && !admin.hasTabData ? (
          <LoadingState message="Loading Super Admin data..." />
        ) : (
          <div role="tabpanel" aria-label={admin.tab}>
            {admin.tab === 'overview' && (
              <AdminOverviewPanel
                summary={admin.dashboard}
                onNavigateTab={admin.setTab}
                onOpenPlans={admin.openPlansTab}
              />
            )}
            {admin.tab === 'shops' && (
              <LazyShops
                shops={admin.shopsList.items}
                pagination={admin.shopsList.pagination}
                search={admin.shopsList.search}
                busy={mutations.busy || admin.loading}
                onSearchChange={admin.shopsList.setSearch}
                onPageChange={admin.shopsList.setPage}
                onToggleShop={(s) => mutations.toggleShopStatus(s, 'isActive')}
                onToggleOwner={(s) => mutations.toggleShopStatus(s, 'ownerActive')}
              />
            )}
            {admin.tab === 'plans' && (
              <LazyPlans
                subView={admin.plansSubView}
                onChangeSubView={admin.setPlansSubView}
                plans={admin.plans}
                subscriptions={admin.subsList.items}
                subsPagination={admin.subsList.pagination}
                subsSearch={admin.subsList.search}
                mutations={mutations}
                onSubsSearchChange={admin.subsList.setSearch}
                onSubsPageChange={admin.subsList.setPage}
              />
            )}
            {admin.tab === 'payments' && <LazyBilling />}
            {admin.tab === 'profile' && session.user && <LazyProfile user={session.user} />}
            {admin.tab === 'activity' && (
              <LazyActivity
                items={admin.activityList.items}
                pagination={admin.activityList.pagination}
                search={admin.activityList.search}
                onSearchChange={admin.activityList.setSearch}
                onPageChange={admin.activityList.setPage}
              />
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
