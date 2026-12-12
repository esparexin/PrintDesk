'use client';

import { useState } from 'react';
import type { AuthSessionResponse } from '@printdesk/contracts';
import { useShopWorkspace } from '../../hooks/useShopWorkspace';
import { LoadingState } from '../ui/LoadingState';
import { Panel } from '../ui/Panel';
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

/** Orchestrates shop switching, primary Print Requests queue, QR access, settings, and team. */
export function ShopWorkspaceView({ session, authError, onSwitchShop }: ShopWorkspaceViewProps) {
  const [showNewShopForm, setShowNewShopForm] = useState(false);
  const [activeTab, setActiveTab] = useState<'orders' | 'shop'>('orders');
  const workspace = useShopWorkspace(session.activeShopId);
  const detail = workspace.shopDetail;

  return (
    <div className="flex flex-col gap-5">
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
          {workspace.loadingDetail && <LoadingState message="Loading shop details..." />}
          {detail && (
            <>
              <Panel as="div" className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                <div>
                  <h1 className="text-xl font-semibold tracking-tight text-[var(--color-text-primary)]">
                    {detail.name}
                  </h1>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    Storefront:{' '}
                    <span className="font-mono text-[var(--color-text-primary)]">
                      /s/{detail.slug}
                    </span>{' '}
                    · {detail.isActive ? 'Active' : 'Paused'} · Role: {detail.myRole}
                  </p>
                </div>
                <div role="tablist" aria-label="Workspace sections" className="flex gap-2">
                  {(['orders', 'shop'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === tab}
                      onClick={() => setActiveTab(tab)}
                      className={`min-h-11 cursor-pointer rounded-[var(--radius-md)] border px-3.5 py-2 text-sm font-medium transition-colors ${
                        activeTab === tab
                          ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-accent-foreground)]'
                          : 'border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]'
                      }`}
                    >
                      {tab === 'orders' ? 'Print Requests' : 'Shop & QR'}
                    </button>
                  ))}
                </div>
              </Panel>

              {activeTab === 'orders' ? (
                <OperatorOrdersWorkspace key={detail.id} shopId={detail.id} />
              ) : (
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
            </>
          )}
        </>
      )}
    </div>
  );
}
