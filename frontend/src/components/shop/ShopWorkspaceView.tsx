'use client';

import {
  canRegisterOwnedShop,
  type AuthSessionResponse,
  type OperatorMenuGroup,
} from '@printdesk/contracts';
import { useMyInvitations } from '../../hooks/useMyInvitations';
import {
  useOperatorNavigation,
  type OperatorNavigationState,
} from '../../hooks/useOperatorNavigation';
import { useShopActivity } from '../../hooks/useShopActivity';
import { useShopWorkspace } from '../../hooks/useShopWorkspace';
import { Button } from '../ui/Button';
import { StatusBanner } from '../ui/StatusBanner';
import { WorkspaceSidebar } from '../ui/WorkspaceSidebar';
import { OperatorSectionContent } from './OperatorSectionContent';
import { PendingMyInvitesBanner } from './PendingMyInvitesBanner';
import { ShopSwitcher } from './ShopSwitcher';

export interface ShopWorkspaceViewProps {
  session: AuthSessionResponse;
  authError: string | null;
  onSwitchShop: (shopId: string) => Promise<void>;
  navigation?: OperatorNavigationState | undefined;
  onLogout?: (() => void) | undefined;
}

const GROUP_LABELS: Record<OperatorMenuGroup, string> = {
  operations: 'Counter',
  management: 'Management',
  account: 'Account',
};

/** Coordinates vertical sidebar navigation, invitations, and role-authorized operator sections. */
export function ShopWorkspaceView({
  session,
  authError,
  onSwitchShop,
  navigation,
  onLogout,
}: ShopWorkspaceViewProps) {
  const fallbackNav = useOperatorNavigation(session);
  const nav = navigation ?? fallbackNav;
  const activeShopId = session.activeShopId ?? nav.activeMembership?.shopId ?? null;
  const workspace = useShopWorkspace(activeShopId, nav.activeMenu === 'staff');
  const myInvites = useMyInvitations();
  const detail = workspace.shopDetail;
  const canCreateOwnedShop = canRegisterOwnedShop(session.memberships);
  const activity = useShopActivity(
    activeShopId,
    nav.activeMenu === 'shop-settings' && detail?.myRole === 'OWNER',
  );

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
      <WorkspaceSidebar
        ariaLabel="Workspace menu"
        items={nav.visibleMenus.map((m) => ({
          key: m.key,
          label: m.label,
          groupLabel: GROUP_LABELS[m.group],
        }))}
        activeKey={nav.activeMenu}
        onSelect={nav.selectMenu}
        header={
          session.memberships.length > 0 ? (
            <ShopSwitcher
              memberships={session.memberships}
              activeShopId={activeShopId}
              detail={detail}
              onSelectShop={(id) => void onSwitchShop(id)}
            />
          ) : (
            <p className="text-sm font-semibold text-[var(--color-text-primary)]">No active shop</p>
          )
        }
        footer={
          onLogout && (
            <Button variant="secondary" size="sm" onClick={onLogout} className="w-full">
              Sign out
            </Button>
          )
        }
      />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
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
        <OperatorSectionContent
          activeMenu={nav.activeMenu}
          session={session}
          activeShopId={activeShopId}
          detail={detail}
          loadingDetail={workspace.loadingDetail}
          invitations={workspace.invitations}
          busy={workspace.busy}
          canCreateOwnedShop={canCreateOwnedShop}
          activity={activity}
          onSelectMenu={nav.selectMenu}
          onCreateShop={workspace.registerShop}
          onSaveSettings={workspace.saveShopSettings}
          onSendInvite={workspace.sendInvitation}
          onRevokeInvite={workspace.revokeInvitation}
          onUpdateRole={workspace.updateMemberRole}
          onRemoveMember={workspace.removeMember}
          onRefreshDetail={workspace.refreshDetail}
        />
      </div>
    </div>
  );
}
