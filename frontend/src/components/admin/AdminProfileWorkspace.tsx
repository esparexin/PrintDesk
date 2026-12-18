'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import {
  hasPlatformPermission,
  type AuthUserDto,
  type PlatformAccessDto,
} from '@printdesk/contracts';
import { AccountSettingsPanel } from '../auth/AccountSettingsPanel';
import { LoadingState } from '../ui/LoadingState';
import { TabList } from '../ui/TabList';

const LazyAdminSiteLegalPanel = dynamic(
  () => import('./AdminSiteLegalPanel').then((m) => m.AdminSiteLegalPanel),
  { loading: () => <LoadingState message="Loading site & legal configuration…" /> },
);

type ProfileSubView = 'account' | 'siteLegal';

const PROFILE_HELP: Record<ProfileSubView, string> = {
  account: 'Manage your platform admin display name, login email, and active devices.',
  siteLegal: 'Configure public Contact Us, Privacy Policy, and Terms & Conditions pages.',
};

export interface AdminProfileWorkspaceProps {
  user: AuthUserDto;
  platformAccess: PlatformAccessDto | null;
}

/** Platform Admin Profile tab combining personal account settings and authorized Contact & Legal pages. */
export function AdminProfileWorkspace({ user, platformAccess }: AdminProfileWorkspaceProps) {
  const [subView, setSubView] = useState<ProfileSubView>('account');
  const canManageLegal = hasPlatformPermission(platformAccess, 'platform.legal.manage');
  const activeView: ProfileSubView = canManageLegal ? subView : 'account';

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {canManageLegal && (
          <TabList
            label="Profile and contact sections"
            variant="solid"
            size="sm"
            value={activeView}
            onChange={setSubView}
            items={[
              { value: 'account', label: 'Account Profile' },
              { value: 'siteLegal', label: 'Contact & Legal' },
            ]}
          />
        )}
        <p className="text-xs text-[var(--color-text-secondary)]">{PROFILE_HELP[activeView]}</p>
      </div>

      {activeView === 'account' ? (
        <AccountSettingsPanel user={user} />
      ) : (
        <LazyAdminSiteLegalPanel />
      )}
    </div>
  );
}
