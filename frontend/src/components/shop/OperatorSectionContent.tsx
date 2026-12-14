'use client';

import type {
  AddShopMemberInput,
  AuthSessionResponse,
  CreateShopInput,
  OperatorMenuKey,
  ShopDetailDto,
  StaffInvitationDto,
  UpdateShopInput,
} from '@printdesk/contracts';
import type { useShopActivity } from '../../hooks/useShopActivity';
import { AccountSettingsPanel } from '../auth/AccountSettingsPanel';
import { OwnerBillingSection } from '../billing/OwnerBillingSection';
import { LoadingState } from '../ui/LoadingState';
import { StatusBanner } from '../ui/StatusBanner';
import { HelpSupportSection } from './HelpSupportSection';
import { MemberManager } from './MemberManager';
import { OperatorOrdersWorkspace } from './OperatorOrdersWorkspace';
import { ShopActivityPanel } from './ShopActivityPanel';
import { ShopOnboardingForm } from './ShopOnboardingForm';
import { ShopQrCard } from './ShopQrCard';
import { ShopRegisterPrompt } from './ShopRegisterPrompt';
import { ShopSettingsPanel } from './ShopSettingsPanel';
import { ShopSubscriptionBanner } from './ShopSubscriptionBanner';

export interface OperatorSectionContentProps {
  activeMenu: OperatorMenuKey;
  session: AuthSessionResponse;
  activeShopId: string | null;
  detail: ShopDetailDto | null;
  loadingDetail: boolean;
  invitations: StaffInvitationDto[];
  busy: boolean;
  canCreateOwnedShop: boolean;
  activity: ReturnType<typeof useShopActivity>;
  onSelectMenu: (key: OperatorMenuKey) => void;
  onCreateShop: (input: CreateShopInput) => Promise<boolean>;
  onSaveSettings: (input: UpdateShopInput) => Promise<void>;
  onSendInvite: (input: AddShopMemberInput) => Promise<boolean>;
  onRevokeInvite: (invitationId: string) => Promise<boolean>;
  onUpdateRole: (input: AddShopMemberInput) => Promise<boolean>;
  onRemoveMember: (memberId: string) => Promise<void>;
  onRefreshDetail: () => void;
}

/** Renders the active operator workspace section with strict role and shop-state scoping. */
export function OperatorSectionContent(props: OperatorSectionContentProps) {
  const { activeMenu, session, activeShopId, detail, loadingDetail } = props;

  if (activeMenu === 'account' && session.user) return <AccountSettingsPanel user={session.user} />;
  if (activeMenu === 'help') return <HelpSupportSection />;
  if (activeMenu === 'billing') {
    return (
      <div className="flex flex-col gap-4">
        {detail && <ShopSubscriptionBanner detail={detail} />}
        <OwnerBillingSection enabled onSubscriptionUpdated={props.onRefreshDetail} />
      </div>
    );
  }
  if (session.memberships.length === 0 || !activeShopId) {
    return (
      <ShopOnboardingForm
        title="Set up your print shop"
        busy={props.busy}
        onSubmit={props.onCreateShop}
      />
    );
  }
  if (activeMenu === 'print-requests') {
    return (
      <>
        {detail && (
          <ShopSubscriptionBanner
            detail={detail}
            compactWarningOnly
            onGoToBilling={() => props.onSelectMenu('billing')}
          />
        )}
        <OperatorOrdersWorkspace key={activeShopId} shopId={activeShopId} />
      </>
    );
  }
  if (loadingDetail && !detail) return <LoadingState message="Loading shop details..." />;
  if (!detail) return null;

  if (activeMenu === 'shop-qr') {
    const paused = detail.archivedAt !== null || !detail.isActive;
    const pausedMsg = detail.archivedAt
      ? 'This shop is archived. Customer uploads on this QR link are paused until restored.'
      : 'This storefront link is currently paused. Enable it in Shop Settings for uploads.';
    return (
      <div className="flex flex-col gap-4">
        {paused && <StatusBanner tone="warning" message={pausedMsg} />}
        <ShopQrCard shop={detail} />
      </div>
    );
  }

  if (activeMenu === 'staff') {
    return (
      <div className="flex flex-col gap-4">
        <ShopSubscriptionBanner detail={detail} />
        <MemberManager
          members={detail.members}
          invitations={props.invitations}
          myRole={detail.myRole}
          subscription={detail.subscription}
          archived={detail.archivedAt !== null}
          busy={props.busy}
          onSendInvite={props.onSendInvite}
          onRevokeInvite={props.onRevokeInvite}
          onUpdateRole={props.onUpdateRole}
          onRemoveMember={props.onRemoveMember}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {props.canCreateOwnedShop && (
        <ShopRegisterPrompt busy={props.busy} onCreateShop={props.onCreateShop} />
      )}
      <ShopSettingsPanel
        key={`${detail.id}:${detail.name}:${String(detail.isActive)}:${detail.archivedAt ?? ''}`}
        shop={detail}
        busy={props.busy}
        onSave={props.onSaveSettings}
      />
      {detail.myRole === 'OWNER' && (
        <ShopActivityPanel
          items={props.activity.items}
          nextCursor={props.activity.nextCursor}
          loading={props.activity.loading}
          loadingMore={props.activity.loadingMore}
          error={props.activity.error}
          onRefresh={props.activity.refresh}
          onLoadMore={() => void props.activity.loadMore()}
        />
      )}
    </div>
  );
}
