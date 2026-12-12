'use client';

import { useState } from 'react';
import type { AuthSessionResponse } from '@printdesk/contracts';
import { useShopWorkspace } from '../../hooks/useShopWorkspace';
import { StatusBanner } from '../ui/StatusBanner';
import { MemberManager } from './MemberManager';
import { ShopOnboardingForm } from './ShopOnboardingForm';
import { ShopQrCard } from './ShopQrCard';
import { ShopSettingsPanel } from './ShopSettingsPanel';
import { ShopSwitcher } from './ShopSwitcher';

export interface ShopWorkspaceViewProps {
  session: AuthSessionResponse;
  authError: string | null;
  onRefreshSession: () => Promise<void>;
  onSwitchShop: (shopId: string) => Promise<void>;
}

/**
 * Orchestrates authenticated operator shop onboarding, settings, QR access, and team membership.
 */
export function ShopWorkspaceView({
  session,
  authError,
  onRefreshSession,
  onSwitchShop,
}: ShopWorkspaceViewProps) {
  const [showNewShopForm, setShowNewShopForm] = useState(false);
  const workspace = useShopWorkspace(session.activeShopId, onRefreshSession);
  const memberships = session.memberships;

  return (
    <div className="flex flex-col gap-6">
      {(authError || workspace.error) && (
        <StatusBanner tone="error" message={(authError ?? workspace.error) as string} />
      )}
      {workspace.notice && <StatusBanner tone="success" message={workspace.notice} />}

      {memberships.length === 0 ? (
        <ShopOnboardingForm
          title="Set up your print shop"
          busy={workspace.busy}
          onSubmit={(input) => workspace.registerShop(input)}
        />
      ) : (
        <>
          <ShopSwitcher
            memberships={memberships}
            activeShopId={session.activeShopId}
            onSelectShop={(shopId) => void onSwitchShop(shopId)}
            onToggleNewShop={() => setShowNewShopForm((prev) => !prev)}
            showNewShopForm={showNewShopForm}
          />
          {showNewShopForm && (
            <ShopOnboardingForm
              title="Register another shop"
              busy={workspace.busy}
              onSubmit={async (input) => {
                const ok = await workspace.registerShop(input);
                if (ok) setShowNewShopForm(false);
                return ok;
              }}
              onCancel={() => setShowNewShopForm(false)}
            />
          )}
          {workspace.loadingDetail && (
            <p className="text-sm text-[var(--color-text-secondary)]">Loading shop details...</p>
          )}
          {workspace.shopDetail && (
            <>
              <ShopQrCard shop={workspace.shopDetail} />
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <ShopSettingsPanel
                  key={`${workspace.shopDetail.id}:${workspace.shopDetail.name}:${String(workspace.shopDetail.isActive)}`}
                  shop={workspace.shopDetail}
                  busy={workspace.busy}
                  onSave={workspace.saveShopSettings}
                />
                <MemberManager
                  members={workspace.shopDetail.members}
                  myRole={workspace.shopDetail.myRole}
                  busy={workspace.busy}
                  onAddMember={workspace.inviteMember}
                  onRemoveMember={workspace.removeMember}
                />
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
