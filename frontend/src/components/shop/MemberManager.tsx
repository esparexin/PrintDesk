'use client';

import { useState } from 'react';
import {
  canInviteOrPromoteRole,
  type AddShopMemberInput,
  type ShopMemberDto,
  type StaffInvitationDto,
  type UserRole,
} from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { DataTable, type DataTableColumn } from '../ui/DataTable';
import { Panel } from '../ui/Panel';
import { MemberInviteForm } from './MemberInviteForm';
import { PendingInvitationsList } from './PendingInvitationsList';

export interface MemberManagerProps {
  members: ShopMemberDto[];
  invitations: StaffInvitationDto[];
  myRole: UserRole;
  archived?: boolean;
  busy: boolean;
  onSendInvite: (input: AddShopMemberInput) => Promise<boolean>;
  onRevokeInvite: (invitationId: string) => Promise<boolean>;
  onUpdateRole?: (input: AddShopMemberInput) => Promise<boolean>;
  onRemoveMember: (memberId: string) => Promise<void>;
}

/**
 * Displays shop team access, pending 24h email invitations, and owner role/removal actions.
 */
export function MemberManager({
  members,
  invitations,
  myRole,
  archived = false,
  busy,
  onSendInvite,
  onRevokeInvite,
  onUpdateRole,
  onRemoveMember,
}: MemberManagerProps) {
  const [pendingRemoval, setPendingRemoval] = useState<ShopMemberDto | null>(null);
  const isOwner = myRole === 'OWNER';

  async function handleConfirmRemoval() {
    if (!pendingRemoval) return;
    await onRemoveMember(pendingRemoval.memberId);
    setPendingRemoval(null);
  }

  const columns: readonly DataTableColumn<ShopMemberDto>[] = [
    {
      key: 'email',
      header: 'Email',
      cellClassName: 'text-[var(--color-text-primary)]',
      renderCell: (member) => member.email,
    },
    {
      key: 'role',
      header: 'Role',
      cellClassName: 'text-[var(--color-text-secondary)]',
      renderCell: (member) => member.role,
    },
    ...(isOwner
      ? [
          {
            key: 'actions',
            header: 'Actions',
            align: 'right' as const,
            renderCell: (member: ShopMemberDto) => {
              const nextRole: UserRole = member.role === 'OWNER' ? 'OPERATOR' : 'OWNER';
              return (
                <div className="flex flex-wrap justify-end gap-2">
                  {onUpdateRole && canInviteOrPromoteRole(nextRole) && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busy || archived}
                      onClick={() => void onUpdateRole({ email: member.email, role: nextRole })}
                    >
                      Make {nextRole}
                    </Button>
                  )}
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={busy || archived}
                    onClick={() => setPendingRemoval(member)}
                  >
                    Remove
                  </Button>
                </div>
              );
            },
          },
        ]
      : []),
  ];

  return (
    <Panel>
      <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">Team access</h2>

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
          <MemberInviteForm busy={busy} disabled={archived} onAddMember={onSendInvite} />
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
        onConfirm={() => void handleConfirmRemoval()}
        onClose={() => setPendingRemoval(null)}
      />
    </Panel>
  );
}
