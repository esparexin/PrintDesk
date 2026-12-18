'use client';

import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';
import {
  hasPlatformPermission,
  type AuthSessionResponse,
  type PlatformAccessDto,
  type PlatformConsoleTabKey,
} from '@printdesk/contracts';
import type { useAdminConsole } from '../../hooks/useAdminConsole';
import type { useAdminMutations } from '../../hooks/useAdminPlanMutations';
import { LoadingState } from '../ui/LoadingState';
import { AdminOverviewPanel } from './AdminOverviewPanel';

const tabLoading = () => <LoadingState message="Loading Admin Console data..." />;
const lazyTab = <P extends object>(loader: () => Promise<ComponentType<P>>) =>
  dynamic(loader, { loading: tabLoading });

const LazyShops = lazyTab(() => import('./AdminShopsPanel').then((m) => m.AdminShopsPanel));
const LazyOwners = lazyTab(() => import('./AdminOwnersPanel').then((m) => m.AdminOwnersPanel));
const LazyPlatformTeam = lazyTab(() =>
  import('./AdminPlatformTeamPanel').then((m) => m.AdminPlatformTeamPanel),
);
const LazyRoles = lazyTab(() =>
  import('./AdminPlatformRolesPanel').then((m) => m.AdminPlatformRolesPanel),
);
const LazyPlans = lazyTab(() => import('./AdminPlansWorkspace').then((m) => m.AdminPlansWorkspace));
const LazyBilling = lazyTab(() => import('./AdminBillingPanel').then((m) => m.AdminBillingPanel));
const LazyProfile = lazyTab(() =>
  import('./AdminProfileWorkspace').then((m) => m.AdminProfileWorkspace),
);
const LazyActivity = lazyTab(() =>
  import('./AdminActivityPanel').then((m) => m.AdminActivityPanel),
);

export interface AdminTabPanelsProps {
  activeTab: PlatformConsoleTabKey;
  platformAccess: PlatformAccessDto | null;
  session: AuthSessionResponse;
  admin: ReturnType<typeof useAdminConsole>;
  mutations: ReturnType<typeof useAdminMutations>;
}

/** Lazy-loaded tab panel router for the /admin Platform Admin Console. */
export function AdminTabPanels({
  activeTab,
  platformAccess,
  session,
  admin,
  mutations,
}: AdminTabPanelsProps) {
  return (
    <div role="tabpanel" aria-label={activeTab}>
      {activeTab === 'overview' && (
        <AdminOverviewPanel
          summary={admin.dashboard}
          platformAccess={platformAccess}
          onNavigateTab={admin.setTab}
          onOpenPlans={admin.openPlansTab}
        />
      )}
      {activeTab === 'shops' && (
        <LazyShops
          shops={admin.shopsList.items}
          pagination={admin.shopsList.pagination}
          search={admin.shopsList.search}
          busy={mutations.busy || admin.loading}
          canManageStatus={hasPlatformPermission(platformAccess, 'platform.shops.manage_status')}
          onSearchChange={admin.shopsList.setSearch}
          onPageChange={admin.shopsList.setPage}
          onToggleShop={mutations.toggleShopStatus}
        />
      )}
      {activeTab === 'owners' && (
        <LazyOwners platformAccess={platformAccess} reloadKey={admin.reloadNonce} />
      )}
      {activeTab === 'platform-team' && session.user && (
        <LazyPlatformTeam
          actorUserId={session.user.id}
          actorAccess={platformAccess}
          reloadKey={admin.reloadNonce}
        />
      )}
      {activeTab === 'roles' && (
        <LazyRoles actorAccess={platformAccess} reloadKey={admin.reloadNonce} />
      )}
      {activeTab === 'plans' && (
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
      {activeTab === 'payments' && <LazyBilling />}
      {activeTab === 'profile' && session.user && (
        <LazyProfile user={session.user} platformAccess={platformAccess} />
      )}
      {activeTab === 'activity' && (
        <LazyActivity
          items={admin.activityList.items}
          pagination={admin.activityList.pagination}
          search={admin.activityList.search}
          onSearchChange={admin.activityList.setSearch}
          onPageChange={admin.activityList.setPage}
        />
      )}
    </div>
  );
}
