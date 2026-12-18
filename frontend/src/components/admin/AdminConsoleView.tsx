'use client';

import {
  getVisiblePlatformConsoleTabs,
  type AuthSessionResponse,
  type PlatformConsoleTabKey,
} from '@printdesk/contracts';
import { useAdminConsole } from '../../hooks/useAdminConsole';
import { useAdminMutations } from '../../hooks/useAdminPlanMutations';
import { getPlatformRoleTone, resolveSessionPlatformAccess } from '../../lib/adminUserFormatting';
import { AppShell } from '../ui/AppShell';
import { Button } from '../ui/Button';
import { SkeletonList } from '../ui/Skeleton';
import { StatusBadge } from '../ui/StatusBadge';
import { StatusBanner } from '../ui/StatusBanner';
import { TabList, type TabOption } from '../ui/TabList';
import { AdminTabPanels } from './AdminTabPanels';

export interface AdminConsoleViewProps {
  session: AuthSessionResponse;
  onLogout: () => Promise<void>;
}

/**
 * Top-level authenticated Platform Admin workspace orchestrating permission-gated console tabs.
 */
export function AdminConsoleView({ session, onLogout }: AdminConsoleViewProps) {
  const platformAccess = resolveSessionPlatformAccess(session);
  const visibleTabs: readonly TabOption<PlatformConsoleTabKey>[] = getVisiblePlatformConsoleTabs(
    platformAccess,
  ).map((item) => ({ value: item.key, label: item.label }));
  const admin = useAdminConsole(true);
  const mutations = useAdminMutations({
    setShops: admin.shopsList.setItems,
    setPlans: admin.setPlans,
    setSubscriptions: admin.subsList.setItems,
  });

  const activeTab = visibleTabs.some((t) => t.value === admin.tab)
    ? admin.tab
    : (visibleTabs[0]?.value ?? 'overview');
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
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-[var(--color-text-primary)]">
                Platform Admin Console
              </h1>
              {platformAccess && (
                <StatusBadge tone={getPlatformRoleTone(platformAccess.roleKey)}>
                  {platformAccess.roleName}
                </StatusBadge>
              )}
            </div>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Platform governance, shops, shop owners, internal platform team, roles, and billing.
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
          label="Admin Console sections"
          items={visibleTabs}
          value={activeTab}
          onChange={admin.setTab}
          scrollable
        />
        {bannerError && <StatusBanner tone="error" message={bannerError} />}
        {mutations.notice && !bannerError && (
          <StatusBanner tone="success" message={mutations.notice} />
        )}
        {admin.loading && !admin.hasTabData ? (
          <SkeletonList label="Loading Admin Console data..." rows={5} />
        ) : (
          <AdminTabPanels
            activeTab={activeTab}
            platformAccess={platformAccess}
            session={session}
            admin={admin}
            mutations={mutations}
          />
        )}
      </div>
    </AppShell>
  );
}
