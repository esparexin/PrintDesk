'use client';

import { useState } from 'react';
import type {
  AddShopMemberInput,
  ShopMemberDto,
  ShopSubscriptionSummaryDto,
  StaffInvitationDto,
  UserRole,
} from '@printdesk/contracts';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { DataTable, type DataTableColumn } from '../ui/DataTable';
import { Panel } from '../ui/Panel';
import { RowActions } from '../ui/RowActions';
import { MemberInviteForm } from './MemberInviteForm';
import { PendingInvitationsList } from './PendingInvitationsList';
import { buildMemberActionItems, getShopStaffQuota } from './ShopSubscriptionBanner';

export interface MemberManagerProps {
  members: ShopMemberDto[];
  invitations: StaffInvitationDto[];
  myRole: UserRole;
  subscription?: ShopSubscriptionSummaryDto | undefined;
  archived?: boolean;
  busy: boolean;
  error?: string | null | undefined;
  serverInviteError?: string | null | undefined;
  onClearError?: (() => void) | undefined;
  onSendInvite: (input: AddShopMemberInput) => Promise<boolean>;
  onRevokeInvite: (invitationId: string) => Promise<boolean>;
  onUpdateRole?: (input: AddShopMemberInput) => Promise<boolean>;
  onRemoveMember: (memberId: string) => Promise<boolean | void>;
}

/**
 * Displays shop team access, pending 24h email invitations, and owner role/removal actions.
 */
export function MemberManager(props: MemberManagerProps) {
  const { members, invitations, myRole, subscription, archived = false, busy } = props;
  const { error, serverInviteError, onClearError, onSendInvite, onRevokeInvite } = props;
  const { onUpdateRole, onRemoveMember } = props;
  const [pendingRemoval, setPendingRemoval] = useState<ShopMemberDto | null>(null);
  const isOwner = myRole === 'OWNER';
  const { activeOperators, quotaReached } = getShopStaffQuota(members, invitations, subscription);

  async function handleConfirmRemoval() {
    if (!pendingRemoval) return;
    const ok = await onRemoveMember(pendingRemoval.memberId);
    if (ok !== false) setPendingRemoval(null);
  }

  const columns: readonly DataTableColumn<ShopMemberDto>[] = [
    {
      key: 'email',
      header: 'Email',
      cellClassName: 'text-[var(--color-text-primary)]',
      renderCell: (m) => m.email,
    },
    {
      key: 'role',
      header: 'Role',
      cellClassName: 'text-[var(--color-text-secondary)]',
      renderCell: (m) => m.role,
    },
    ...(isOwner
      ? [
          {
            key: 'actions',
            header: 'Actions',
            align: 'right' as const,
            renderCell: (member: ShopMemberDto) => (
              <RowActions
                items={buildMemberActionItems({
                  member,
                  disabled: busy || archived,
                  onUpdateRole,
                  onRemove: () => {
                    onClearError?.();
                    setPendingRemoval(member);
                  },
                })}
              />
            ),
          },
        ]
      : []),
  ];

  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">Team access</h2>
        {subscription && (
          <span className="text-xs tabular-nums text-[var(--color-text-secondary)]">
            {activeOperators} / {subscription.maxStaffPerOwner} staff seats
          </span>
        )}
      </div>

      <div className="mt-4">
        <DataTable
          caption="Shop team members"
          columns={columns}
          rows={members}
          getRowKey={(member) => member.memberId}
          density="comfortable"
        />
      </div>

      {isOwner && (
        <>
          <p className="mt-3 text-xs text-[var(--color-text-secondary)]">
            V1 roles: Owners manage shop settings, staff, and billing; Operators handle print
            requests and counter QR.
          </p>
          <MemberInviteForm
            busy={busy}
            disabled={archived || quotaReached}
            serverFieldError={serverInviteError}
            onAddMember={onSendInvite}
          />
          <PendingInvitationsList invitations={invitations} busy={busy} onRevoke={onRevokeInvite} />
        </>
      )}

      <ConfirmDialog
        open={pendingRemoval !== null}
        title="Remove team member?"
        description={
          pendingRemoval
            ? `Remove ${pendingRemoval.email} (${pendingRemoval.role}) from this shop? Their active workspace access will end immediately.`
            : ''
        }
        confirmLabel="Remove access"
        busy={busy}
        error={pendingRemoval ? error : null}
        onConfirm={() => void handleConfirmRemoval()}
        onClose={() => setPendingRemoval(null)}
      />
    </Panel>
  );
}
