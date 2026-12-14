'use client';

import type { AuthSessionResponse, OperatorMenuKey } from '@printdesk/contracts';
import type { useShopActivity } from '../../hooks/useShopActivity';
import type { useShopWorkspace } from '../../hooks/useShopWorkspace';
import { AccountSettingsPanel } from '../auth/AccountSettingsPanel';
import { OwnerBillingSection } from '../billing/OwnerBillingSection';
import { LoadingState } from '../ui/LoadingState';
import { StatusBanner } from '../ui/StatusBanner';
import { HelpSupportSection } from './HelpSupportSection';
import { MemberManager } from './MemberManager';
import { OperatorOrdersWorkspace } from './OperatorOrdersWorkspace';
import { ShopActivityPanel } from './ShopActivityPanel';
import { ShopOnboardingForm } from './ShopOnboardingForm';
import { ShopProfileSection } from './ShopProfileSection';
import { ShopQrCard } from './ShopQrCard';
import { ShopRegisterPrompt } from './ShopRegisterPrompt';
import { ShopSettingsPanel } from './ShopSettingsPanel';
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

  if (activeMenu === 'shop-qr') {
    const pausedMsg = detail.archivedAt
      ? 'This shop is archived. Customer uploads on this QR link are paused until restored.'
      : !detail.isActive
        ? 'This storefront link is currently paused. Enable it in Settings for uploads.'
        : null;
    return (
      <div className="flex flex-col gap-4">
        {pausedMsg && <StatusBanner tone="warning" message={pausedMsg} />}
        <ShopQrCard shop={detail} />
      </div>
    );
  }

  if (activeMenu === 'shop-profile') return <ShopProfileSection shop={detail} />;

  if (activeMenu === 'staff') {
    return (
      <div className="flex flex-col gap-4">
        <ShopSubscriptionBanner detail={detail} />
        <MemberManager
          members={detail.members}
          invitations={workspace.invitations}
          myRole={detail.myRole}
          subscription={detail.subscription}
          archived={detail.archivedAt !== null}
          busy={busy}
          onSendInvite={workspace.sendInvitation}
          onRevokeInvite={workspace.revokeInvitation}
          onUpdateRole={workspace.updateMemberRole}
          onRemoveMember={workspace.removeMember}
        />
      </div>
    );
  }

  if (activeMenu === 'activity') {
    return (
      <ShopActivityPanel
        items={activity.items}
        nextCursor={activity.nextCursor}
        loading={activity.loading}
        loadingMore={activity.loadingMore}
        error={activity.error}
        onRefresh={activity.refresh}
        onLoadMore={() => void activity.loadMore()}
      />
    );
  }

  return (
    <ShopSettingsPanel
      key={`${detail.id}:${detail.name}:${String(detail.isActive)}:${detail.archivedAt ?? ''}`}
      shop={detail}
      busy={busy}
      onSave={workspace.saveShopSettings}
    />
  );
}
