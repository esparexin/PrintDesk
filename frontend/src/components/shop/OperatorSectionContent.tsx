'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import type { AuthSessionResponse, OperatorMenuKey } from '@printdesk/contracts';
import type { useShopActivity } from '../../hooks/useShopActivity';
import type { useShopWorkspace } from '../../hooks/useShopWorkspace';
import { AccountSettingsPanel } from '../auth/AccountSettingsPanel';
import { LoadingState } from '../ui/LoadingState';
import { OperatorOrdersWorkspace } from './OperatorOrdersWorkspace';
import { ShopManagementSection } from './ShopManagementSection';
import { ShopOnboardingForm } from './ShopOnboardingForm';
import { ShopRegisterPrompt } from './ShopRegisterPrompt';
import { ShopSubscriptionBanner } from './ShopSubscriptionBanner';

const LazyOwnerBillingSection = dynamic(
  () => import('../billing/OwnerBillingSection').then((m) => m.OwnerBillingSection),
  { loading: () => <LoadingState message="Loading billing details…" /> },
);
const LazyHelpSupportSection = dynamic(
  () => import('./HelpSupportSection').then((m) => m.HelpSupportSection),
  { loading: () => <LoadingState message="Loading help & support…" /> },
);

export interface OperatorSectionContentProps {
  activeMenu: OperatorMenuKey;
  session: AuthSessionResponse;
  activeShopId: string | null;
  canCreateOwnedShop: boolean;
  workspace: ReturnType<typeof useShopWorkspace>;
  activity: ReturnType<typeof useShopActivity>;
  onSelectMenu: (key: OperatorMenuKey) => void;
}

/** Renders the active operator workspace section while preserving queue/SSE continuity across tab hops. */
export function OperatorSectionContent({
  activeMenu,
  session,
  activeShopId,
  canCreateOwnedShop,
  workspace,
  activity,
  onSelectMenu,
}: OperatorSectionContentProps) {
  const { shopDetail: detail, loadingDetail, busy } = workspace;
  const [ordersShopId, setOrdersShopId] = useState<string | null>(
    activeMenu === 'print-requests' ? activeShopId : null,
  );
  if (activeMenu === 'print-requests' && activeShopId && ordersShopId !== activeShopId) {
    setOrdersShopId(activeShopId);
  } else if (ordersShopId && ordersShopId !== activeShopId) {
    setOrdersShopId(null);
  }

  if (activeMenu === 'help') return <LazyHelpSupportSection />;
  if (session.memberships.length === 0 || !activeShopId) {
    return (
      <div className="flex flex-col gap-4">
        <ShopOnboardingForm
          title="Set up your print shop"
          busy={busy}
          error={workspace.error}
          serverFieldErrors={workspace.fieldErrors}
          onSubmit={workspace.registerShop}
        />
        {activeMenu === 'account' && session.user && <AccountSettingsPanel user={session.user} />}
      </div>
    );
  }

  const isOrdersActive = activeMenu === 'print-requests';
  const showOrdersShell = ordersShopId === activeShopId;
  const renderNonOrdersSection = () => {
    if (isOrdersActive) return null;
    if (activeMenu === 'account' && session.user) {
      return (
        <div className="flex flex-col gap-4">
          {canCreateOwnedShop && (
            <ShopRegisterPrompt
              busy={busy}
              error={workspace.error}
              serverFieldErrors={workspace.fieldErrors}
              onCreateShop={workspace.registerShop}
            />
          )}
          <AccountSettingsPanel user={session.user} />
        </div>
      );
    }
    if (activeMenu === 'billing') {
      return (
        <div className="flex flex-col gap-4">
          {detail && <ShopSubscriptionBanner detail={detail} />}
          <LazyOwnerBillingSection enabled onSubscriptionUpdated={workspace.refreshDetail} />
        </div>
      );
    }
    if (loadingDetail && !detail) return <LoadingState message="Loading shop details..." />;
    if (!detail) return null;

    return (
      <ShopManagementSection
        activeMenu={activeMenu}
        detail={detail}
        workspace={workspace}
        activity={activity}
      />
    );
  };

  return (
    <>
      {showOrdersShell && (
        <div className={isOrdersActive ? 'flex flex-col gap-3' : 'hidden'}>
          {detail && (
            <ShopSubscriptionBanner
              detail={detail}
              compactWarningOnly
              onGoToBilling={() => onSelectMenu('billing')}
            />
          )}
          <OperatorOrdersWorkspace
            key={activeShopId}
            shopId={activeShopId}
            isActiveTab={isOrdersActive}
          />
        </div>
      )}
      {renderNonOrdersSection()}
    </>
  );
}
