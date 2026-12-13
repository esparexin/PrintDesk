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

  return (
    <Panel>
      <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">Team access</h2>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">Shop team members</caption>
          <thead>
            <tr className="border-b border-[var(--color-border-subtle)] text-xs uppercase text-[var(--color-text-secondary)]">
              <th scope="col" className="py-2 pr-4 font-medium">
                Email
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                Role
              </th>
              {isOwner && (
                <th scope="col" className="py-2 text-right font-medium">
                  Actions
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {members.map((member) => {
              const nextRole: UserRole = member.role === 'OWNER' ? 'OPERATOR' : 'OWNER';
              return (
                <tr key={member.memberId} className="border-b border-[var(--color-border-subtle)]">
                  <td className="py-3 pr-4 text-[var(--color-text-primary)]">{member.email}</td>
                  <td className="py-3 pr-4 text-[var(--color-text-secondary)]">{member.role}</td>
                  {isOwner && (
                    <td className="py-3 text-right">
                      <div className="flex flex-wrap justify-end gap-2">
                        {onUpdateRole && canInviteOrPromoteRole(nextRole) && (
                          <Button
                            variant="secondary"
                            disabled={busy || archived}
                            onClick={() =>
                              void onUpdateRole({ email: member.email, role: nextRole })
                            }
                          >
                            Make {nextRole}
                          </Button>
                        )}
                        <Button
                          variant="danger"
                          disabled={busy || archived}
                          onClick={() => setPendingRemoval(member)}
                        >
                          Remove
                        </Button>
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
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
