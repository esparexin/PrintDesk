'use client';

import { useState } from 'react';
import type { AddShopMemberInput, ShopMemberDto, UserRole } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Panel } from '../ui/Panel';
import { MemberInviteForm } from './MemberInviteForm';

export interface MemberManagerProps {
  members: ShopMemberDto[];
  myRole: UserRole;
  busy: boolean;
  onAddMember: (input: AddShopMemberInput) => Promise<boolean>;
  onRemoveMember: (memberId: string) => Promise<void>;
}

/**
 * Displays shop team access in an accessible table with confirmation before removing members.
 */
export function MemberManager({
  members,
  myRole,
  busy,
  onAddMember,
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
                  Action
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {members.map((member) => (
              <tr key={member.memberId} className="border-b border-[var(--color-border-subtle)]">
                <td className="py-3 pr-4 text-[var(--color-text-primary)]">{member.email}</td>
                <td className="py-3 pr-4 text-[var(--color-text-secondary)]">{member.role}</td>
                {isOwner && (
                  <td className="py-3 text-right">
                    <Button
                      variant="danger"
                      disabled={busy}
                      onClick={() => setPendingRemoval(member)}
                    >
                      Remove
                    </Button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {isOwner && <MemberInviteForm busy={busy} onAddMember={onAddMember} />}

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
