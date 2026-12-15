'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import type { AuthUserDto } from '@printdesk/contracts';
import { AccountSettingsPanel } from '../auth/AccountSettingsPanel';
import { LoadingState } from '../ui/LoadingState';
import { TabList } from '../ui/TabList';

const LazyAdminSiteLegalPanel = dynamic(
  () => import('./AdminSiteLegalPanel').then((m) => m.AdminSiteLegalPanel),
  { loading: () => <LoadingState message="Loading site & legal configuration…" /> },
);

type ProfileSubView = 'account' | 'siteLegal';

const PROFILE_HELP: Record<ProfileSubView, string> = {
  account: 'Manage your Super Admin display name, login email, and active devices.',
  siteLegal: 'Configure public Contact Us, Privacy Policy, and Terms & Conditions pages.',
};

export interface AdminProfileWorkspaceProps {
  user: AuthUserDto;
}

/** Super Admin Profile tab combining personal account settings and public Contact & Legal pages. */
export function AdminProfileWorkspace({ user }: AdminProfileWorkspaceProps) {
  const [subView, setSubView] = useState<ProfileSubView>('account');

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TabList
          label="Profile and contact sections"
          variant="solid"
          size="sm"
          value={subView}
          onChange={setSubView}
          items={[
            { value: 'account', label: 'Account Profile' },
            { value: 'siteLegal', label: 'Contact & Legal' },
          ]}
        />
        <p className="text-xs text-[var(--color-text-secondary)]">{PROFILE_HELP[subView]}</p>
      </div>

      {subView === 'account' ? <AccountSettingsPanel user={user} /> : <LazyAdminSiteLegalPanel />}
    </div>
  );
}
