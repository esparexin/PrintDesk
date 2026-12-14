'use client';

import { useState } from 'react';
import { canRegisterOwnedShop, type AuthSessionResponse } from '@printdesk/contracts';
import { useMyInvitations } from '../../hooks/useMyInvitations';
import { useShopActivity } from '../../hooks/useShopActivity';
import { useShopWorkspace } from '../../hooks/useShopWorkspace';
import { Button } from '../ui/Button';
import { LoadingState } from '../ui/LoadingState';
import { StatusBanner } from '../ui/StatusBanner';
import { MemberManager } from './MemberManager';
import { OperatorOrdersWorkspace } from './OperatorOrdersWorkspace';
import { PendingMyInvitesBanner } from './PendingMyInvitesBanner';
import { ShopActivityPanel } from './ShopActivityPanel';
import { ShopBillingPanel } from './ShopBillingPanel';
import { ShopOnboardingForm } from './ShopOnboardingForm';
import { ShopQrCard } from './ShopQrCard';
import { ShopSettingsPanel } from './ShopSettingsPanel';
import { ShopSubscriptionBanner } from './ShopSubscriptionBanner';
import { ShopSwitcher } from './ShopSwitcher';

export interface ShopWorkspaceViewProps {
  session: AuthSessionResponse;
  authError: string | null;
  onSwitchShop: (shopId: string) => Promise<void>;
}

/** Coordinates unified shop workspace header, invitations, Print Requests queue, and Shop & Activity management. */
export function ShopWorkspaceView({ session, authError, onSwitchShop }: ShopWorkspaceViewProps) {
  const [showNewShopForm, setShowNewShopForm] = useState(false);
  const [activeTab, setActiveTab] = useState<'orders' | 'shop'>('orders');
  const workspace = useShopWorkspace(session.activeShopId);
  const myInvites = useMyInvitations();
  const detail = workspace.shopDetail;
  const canCreateOwnedShop = canRegisterOwnedShop(session.memberships);
  const activeActivity = useShopActivity(
    session.activeShopId,
    activeTab === 'shop' && detail?.myRole === 'OWNER',
  );

  return (
    <div className="flex flex-col gap-3">
      {(authError || workspace.error) && (
        <StatusBanner tone="error" message={(authError ?? workspace.error) as string} />
      )}
      {workspace.notice && <StatusBanner tone="success" message={workspace.notice} />}

      <PendingMyInvitesBanner
        invitations={myInvites.invitations}
        urlToken={myInvites.urlToken}
        busy={myInvites.busy}
        error={myInvites.error}
        notice={myInvites.notice}
        onAccept={myInvites.accept}
        onDecline={myInvites.decline}
      />

      {session.memberships.length === 0 ? (
        <ShopOnboardingForm
          title="Set up your print shop"
          busy={workspace.busy}
          onSubmit={(input) => workspace.registerShop(input)}
        />
      ) : (
        <>
          <ShopSwitcher
            memberships={session.memberships}
            activeShopId={session.activeShopId}
            detail={detail}
            activeTab={activeTab}
            onSelectShop={(id) => void onSwitchShop(id)}
            onSelectTab={setActiveTab}
          />
          {activeTab === 'orders' && session.activeShopId ? (
            <>
              {detail && <ShopSubscriptionBanner detail={detail} compactWarningOnly />}
              <OperatorOrdersWorkspace key={session.activeShopId} shopId={session.activeShopId} />
            </>
          ) : (
            <div className="flex flex-col gap-4">
              {canCreateOwnedShop && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-4 py-3">
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    Register your own print shop when ready to manage your own counter and QR code.
                  </p>
                  <Button variant="secondary" onClick={() => setShowNewShopForm((prev) => !prev)}>
                    {showNewShopForm ? 'Close shop setup' : 'Register your shop'}
                  </Button>
                </div>
              )}
              {canCreateOwnedShop && showNewShopForm && (
                <ShopOnboardingForm
                  title="Set up your print shop"
                  busy={workspace.busy}
                  onSubmit={async (input) => {
                    const ok = await workspace.registerShop(input);
                    if (ok) setShowNewShopForm(false);
                    return ok;
                  }}
                  onCancel={() => setShowNewShopForm(false)}
                />
              )}
              {workspace.loadingDetail && <LoadingState message="Loading shop details..." />}
              {detail && (
                <>
                  <ShopSubscriptionBanner detail={detail} />
                  <ShopQrCard shop={detail} />
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    <ShopSettingsPanel
                      key={`${detail.id}:${detail.name}:${String(detail.isActive)}:${detail.archivedAt ?? ''}`}
                      shop={detail}
                      busy={workspace.busy}
                      onSave={workspace.saveShopSettings}
                    />
                    <MemberManager
                      members={detail.members}
                      invitations={workspace.invitations}
                      myRole={detail.myRole}
                      subscription={detail.subscription}
                      archived={detail.archivedAt !== null}
                      busy={workspace.busy}
                      onSendInvite={workspace.sendInvitation}
                      onRevokeInvite={workspace.revokeInvitation}
                      onUpdateRole={workspace.updateMemberRole}
                      onRemoveMember={workspace.removeMember}
                    />
                  </div>
                  {detail.myRole === 'OWNER' && (
                    <ShopBillingPanel enabled onSubscriptionUpdated={workspace.refreshDetail} />
                  )}
                  {detail.myRole === 'OWNER' && (
                    <ShopActivityPanel
                      items={activeActivity.items}
                      nextCursor={activeActivity.nextCursor}
                      loading={activeActivity.loading}
                      loadingMore={activeActivity.loadingMore}
                      error={activeActivity.error}
                      onRefresh={activeActivity.refresh}
                      onLoadMore={() => void activeActivity.loadMore()}
                    />
                  )}
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
