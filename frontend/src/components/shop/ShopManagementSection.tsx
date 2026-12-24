'use client';

import type { OperatorMenuKey, ShopDetailDto } from '@printdesk/contracts';
import type { useShopActivity } from '../../hooks/useShopActivity';
import type { useShopWorkspace } from '../../hooks/useShopWorkspace';
import { StatusBanner } from '../ui/StatusBanner';
import { MemberManager } from './MemberManager';
import { ShopActivityPanel } from './ShopActivityPanel';
import { ShopProfileSection } from './ShopProfileSection';
import { ShopQrCard } from './ShopQrCard';
import { ShopSettingsPanel } from './ShopSettingsPanel';
import { ShopSubscriptionBanner } from './ShopSubscriptionBanner';

export interface ShopManagementSectionProps {
  activeMenu: OperatorMenuKey;
  detail: ShopDetailDto;
  workspace: ReturnType<typeof useShopWorkspace>;
  activity: ReturnType<typeof useShopActivity>;
}

/** Renders shop-detail-scoped operator management views (QR, profile, staff, activity, settings). */
export function ShopManagementSection({
  activeMenu,
  detail,
  workspace,
  activity,
}: ShopManagementSectionProps) {
  const { busy } = workspace;

  if (activeMenu === 'shop-qr') {
    const pausedMsg = detail.archivedAt
      ? 'This shop is archived. Customer uploads on this QR link are paused until restored.'
      : !detail.isActive
        ? 'This storefront link is currently paused. Enable it in Settings for uploads.'
        : null;
    return (
      <div className="flex flex-col gap-4">
        {pausedMsg && <StatusBanner tone="warning" message={pausedMsg} />}
        <ShopQrCard key={detail.id} shop={detail} />
      </div>
    );
  }
  if (activeMenu === 'shop-profile') {
    return (
      <ShopProfileSection
        key={detail.id}
        shop={detail}
        busy={busy}
        serverFieldErrors={workspace.fieldErrors}
        onSaveProfile={workspace.saveShopProfile}
        onUploadLogo={workspace.uploadShopLogo}
        onRemoveLogo={workspace.removeShopLogo}
      />
    );
  }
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
          error={workspace.error}
          serverInviteError={workspace.fieldErrors['email'] ?? null}
          onClearError={workspace.clearError}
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
        key={detail.id}
        items={activity.items}
        nextCursor={activity.nextCursor}
        filters={activity.filters}
        loading={activity.loading}
        loadingMore={activity.loadingMore}
        error={activity.error}
        onRefresh={activity.refresh}
        onApplyFilters={activity.applyFilters}
        onResetFilters={activity.resetFilters}
        onLoadMore={() => void activity.loadMore()}
      />
    );
  }

  return (
    <ShopSettingsPanel
      key={`${detail.id}:${String(detail.isActive)}:${detail.archivedAt ?? ''}`}
      shop={detail}
      busy={busy}
      error={workspace.error}
      onClearError={workspace.clearError}
      onSave={workspace.saveShopSettings}
      onDeleteShop={workspace.deleteActiveShop}
    />
  );
}
