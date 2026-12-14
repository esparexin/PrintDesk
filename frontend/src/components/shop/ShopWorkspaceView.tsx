'use client';

import { canRegisterOwnedShop, type AuthSessionResponse } from '@printdesk/contracts';
import { useMyInvitations } from '../../hooks/useMyInvitations';
import {
  useOperatorNavigation,
  type OperatorNavigationState,
} from '../../hooks/useOperatorNavigation';
import { useShopActivity } from '../../hooks/useShopActivity';
import { useShopWorkspace } from '../../hooks/useShopWorkspace';
import { StatusBanner } from '../ui/StatusBanner';
import { WorkspaceTopNav } from '../ui/WorkspaceTopNav';
import { OperatorSectionContent } from './OperatorSectionContent';
import { PendingMyInvitesBanner } from './PendingMyInvitesBanner';

export interface ShopWorkspaceViewProps {
  session: AuthSessionResponse;
  authError: string | null;
  navigation?: OperatorNavigationState | undefined;
  onRefreshSession?: (() => void) | undefined;
}

/** Coordinates horizontal top navigation, invitations, and role-authorized operator sections. */
export function ShopWorkspaceView({
  session,
  authError,
  navigation,
  onRefreshSession,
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
    nav.activeMenu === 'activity' && detail?.myRole === 'OWNER',
  );

  const registerAndRefresh: typeof workspace.registerShop = async (input) => {
    const ok = await workspace.registerShop(input);
    if (ok) onRefreshSession?.();
    return ok;
  };

  const saveProfileAndRefresh: typeof workspace.saveShopProfile = async (input) => {
    const ok = await workspace.saveShopProfile(input);
    if (ok) onRefreshSession?.();
    return ok;
  };

  const saveSettingsAndRefresh: typeof workspace.saveShopSettings = async (input) => {
    await workspace.saveShopSettings(input);
    onRefreshSession?.();
  };

  const deleteAndRefresh: typeof workspace.deleteActiveShop = async (confirmText) => {
    const ok = await workspace.deleteActiveShop(confirmText);
    if (ok) onRefreshSession?.();
    return ok;
  };

  return (
    <div className="flex flex-col gap-3">
      <WorkspaceTopNav
        ariaLabel="Workspace menu"
        items={nav.primaryMenus.map((m) => ({ key: m.key, label: m.label }))}
        activeKey={nav.activeMenu}
        onSelect={nav.selectMenu}
      />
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
        canCreateOwnedShop={canCreateOwnedShop}
        workspace={{
          ...workspace,
          registerShop: registerAndRefresh,
          saveShopSettings: saveSettingsAndRefresh,
          saveShopProfile: saveProfileAndRefresh,
          deleteActiveShop: deleteAndRefresh,
        }}
        activity={activity}
        onSelectMenu={nav.selectMenu}
      />
    </div>
  );
}
