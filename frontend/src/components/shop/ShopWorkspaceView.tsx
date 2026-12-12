'use client';

import { useState } from 'react';
import type { AuthSessionResponse } from '@printdesk/contracts';
import { useShopWorkspace } from '../../hooks/useShopWorkspace';
import { Button } from '../ui/Button';
import { LoadingState } from '../ui/LoadingState';
import { StatusBanner } from '../ui/StatusBanner';
import { MemberManager } from './MemberManager';
import { OperatorOrdersWorkspace } from './OperatorOrdersWorkspace';
import { ShopOnboardingForm } from './ShopOnboardingForm';
import { ShopQrCard } from './ShopQrCard';
import { ShopSettingsPanel } from './ShopSettingsPanel';
import { ShopSwitcher } from './ShopSwitcher';

export interface ShopWorkspaceViewProps {
  session: AuthSessionResponse;
  authError: string | null;
  onSwitchShop: (shopId: string) => Promise<void>;
}

/** Coordinates unified shop workspace header, primary Print Requests queue, and Shop & QR management. */
export function ShopWorkspaceView({ session, authError, onSwitchShop }: ShopWorkspaceViewProps) {
  const [showNewShopForm, setShowNewShopForm] = useState(false);
  const [activeTab, setActiveTab] = useState<'orders' | 'shop'>('orders');
  const workspace = useShopWorkspace(session.activeShopId);
  const detail = workspace.shopDetail;

  return (
    <div className="flex flex-col gap-3">
      {(authError || workspace.error) && (
        <StatusBanner tone="error" message={(authError ?? workspace.error) as string} />
      )}
      {workspace.notice && <StatusBanner tone="success" message={workspace.notice} />}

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
            onSelectShop={(shopId) => void onSwitchShop(shopId)}
            onSelectTab={setActiveTab}
          />

          {activeTab === 'orders' && session.activeShopId ? (
            <OperatorOrdersWorkspace key={session.activeShopId} shopId={session.activeShopId} />
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-4 py-3">
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Manage shop profile, counter QR code, and team access.
                </p>
                <Button variant="secondary" onClick={() => setShowNewShopForm((prev) => !prev)}>
                  {showNewShopForm ? 'Close new shop form' : 'Register another shop'}
                </Button>
              </div>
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
              {workspace.loadingDetail && <LoadingState message="Loading shop details..." />}
              {detail && (
                <>
                  <ShopQrCard shop={detail} />
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    <ShopSettingsPanel
                      key={`${detail.id}:${detail.name}:${String(detail.isActive)}`}
                      shop={detail}
                      busy={workspace.busy}
                      onSave={workspace.saveShopSettings}
                    />
                    <MemberManager
                      members={detail.members}
                      myRole={detail.myRole}
                      busy={workspace.busy}
                      onAddMember={workspace.inviteMember}
                      onRemoveMember={workspace.removeMember}
                    />
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
