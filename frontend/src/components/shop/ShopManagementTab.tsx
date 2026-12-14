'use client';

import type {
  AddShopMemberInput,
  ShopDetailDto,
  StaffInvitationDto,
  UpdateShopInput,
} from '@printdesk/contracts';
import type { ShopActivityItemDto } from '@printdesk/contracts';
import { MemberManager } from './MemberManager';
import { ShopActivityPanel } from './ShopActivityPanel';
import { ShopBillingPanel } from './ShopBillingPanel';
import { ShopQrCard } from './ShopQrCard';
import { ShopSettingsPanel } from './ShopSettingsPanel';
import { ShopSubscriptionBanner } from './ShopSubscriptionBanner';

export interface ShopManagementTabProps {
  detail: ShopDetailDto;
  invitations: StaffInvitationDto[];
  busy: boolean;
  activity: {
    items: ShopActivityItemDto[];
    nextCursor: string | null;
    loading: boolean;
    loadingMore: boolean;
    error: string | null;
    refresh: () => void;
    loadMore: () => Promise<void>;
  };
  onSaveSettings: (input: UpdateShopInput) => Promise<void>;
  onSendInvite: (input: AddShopMemberInput) => Promise<boolean>;
  onRevokeInvite: (invitationId: string) => Promise<boolean>;
  onUpdateRole: (input: AddShopMemberInput) => Promise<boolean>;
  onRemoveMember: (memberId: string) => Promise<void>;
  onRefreshDetail: () => void;
}

/** Renders the Shop & QR tab management sections: subscription, QR, settings, team, billing, and activity. */
export function ShopManagementTab({
  detail,
  invitations,
  busy,
  activity,
  onSaveSettings,
  onSendInvite,
  onRevokeInvite,
  onUpdateRole,
  onRemoveMember,
  onRefreshDetail,
}: ShopManagementTabProps) {
  return (
    <>
      <ShopSubscriptionBanner detail={detail} />
      <ShopQrCard shop={detail} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ShopSettingsPanel
          key={`${detail.id}:${detail.name}:${String(detail.isActive)}:${detail.archivedAt ?? ''}`}
          shop={detail}
          busy={busy}
          onSave={onSaveSettings}
        />
        <MemberManager
          members={detail.members}
          invitations={invitations}
          myRole={detail.myRole}
          subscription={detail.subscription}
          archived={detail.archivedAt !== null}
          busy={busy}
          onSendInvite={onSendInvite}
          onRevokeInvite={onRevokeInvite}
          onUpdateRole={onUpdateRole}
          onRemoveMember={onRemoveMember}
        />
      </div>
      {detail.myRole === 'OWNER' && (
        <>
          <ShopBillingPanel enabled onSubscriptionUpdated={onRefreshDetail} />
          <ShopActivityPanel
            items={activity.items}
            nextCursor={activity.nextCursor}
            loading={activity.loading}
            loadingMore={activity.loadingMore}
            error={activity.error}
            onRefresh={activity.refresh}
            onLoadMore={() => void activity.loadMore()}
          />
        </>
      )}
    </>
  );
}
