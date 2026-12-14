'use client';

import type { AuthSessionResponse, OperatorMenuKey } from '@printdesk/contracts';
import type { useShopActivity } from '../../hooks/useShopActivity';
import type { useShopWorkspace } from '../../hooks/useShopWorkspace';
import { AccountSettingsPanel } from '../auth/AccountSettingsPanel';
import { OwnerBillingSection } from '../billing/OwnerBillingSection';
import { LoadingState } from '../ui/LoadingState';
import { HelpSupportSection } from './HelpSupportSection';
import { OperatorOrdersWorkspace } from './OperatorOrdersWorkspace';
import { ShopManagementSection } from './ShopManagementSection';
import { ShopOnboardingForm } from './ShopOnboardingForm';
import { ShopRegisterPrompt } from './ShopRegisterPrompt';
import { ShopSubscriptionBanner } from './ShopSubscriptionBanner';

export interface OperatorSectionContentProps {
  activeMenu: OperatorMenuKey;
  session: AuthSessionResponse;
  activeShopId: string | null;
  canCreateOwnedShop: boolean;
  workspace: ReturnType<typeof useShopWorkspace>;
  activity: ReturnType<typeof useShopActivity>;
  onSelectMenu: (key: OperatorMenuKey) => void;
}

/** Renders the active operator workspace section with strict role and shop-state scoping. */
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

  if (activeMenu === 'help') return <HelpSupportSection />;
  if (session.memberships.length === 0 || !activeShopId) {
    return (
      <div className="flex flex-col gap-4">
        <ShopOnboardingForm
          title="Set up your print shop"
          busy={busy}
          onSubmit={workspace.registerShop}
        />
        {activeMenu === 'account' && session.user && <AccountSettingsPanel user={session.user} />}
      </div>
    );
  }
  if (activeMenu === 'account' && session.user) {
    return (
      <div className="flex flex-col gap-4">
        {canCreateOwnedShop && (
          <ShopRegisterPrompt busy={busy} onCreateShop={workspace.registerShop} />
        )}
        <AccountSettingsPanel user={session.user} />
      </div>
    );
  }
  if (activeMenu === 'billing') {
    return (
      <div className="flex flex-col gap-4">
        {detail && <ShopSubscriptionBanner detail={detail} />}
        <OwnerBillingSection enabled onSubscriptionUpdated={workspace.refreshDetail} />
      </div>
    );
  }
  if (activeMenu === 'print-requests') {
    return (
      <>
        {detail && (
          <ShopSubscriptionBanner
            detail={detail}
            compactWarningOnly
            onGoToBilling={() => onSelectMenu('billing')}
          />
        )}
        <OperatorOrdersWorkspace key={activeShopId} shopId={activeShopId} />
      </>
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
}
