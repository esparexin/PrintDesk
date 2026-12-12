'use client';

import { useState, type FormEvent } from 'react';
import {
  AddShopMemberSchema,
  USER_ROLES,
  type AddShopMemberInput,
  type ShopMemberDto,
  type UserRole,
} from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';

export interface MemberManagerProps {
  members: ShopMemberDto[];
  myRole: UserRole;
  busy: boolean;
  onAddMember: (input: AddShopMemberInput) => Promise<boolean>;
  onRemoveMember: (memberId: string) => Promise<void>;
}

/**
 * Displays shop operators and owners in an accessible table with owner-only management controls.
 */
export function MemberManager({
  members,
  myRole,
  busy,
  onAddMember,
  onRemoveMember,
}: MemberManagerProps) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('OPERATOR');
  const [formError, setFormError] = useState<string | null>(null);
  const isOwner = myRole === 'OWNER';

  async function handleInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = AddShopMemberSchema.safeParse({ email, role });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Enter a valid email');
      return;
    }
    setFormError(null);
    const added = await onAddMember(parsed.data);
    if (added) {
      setEmail('');
      setRole('OPERATOR');
    }
  }

  return (
    <section className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-6">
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
                      onClick={() => void onRemoveMember(member.memberId)}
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

      {isOwner && (
        <form
          onSubmit={(e) => void handleInvite(e)}
          className="mt-5 flex flex-col gap-4 border-t border-[var(--color-border-subtle)] pt-5 sm:flex-row sm:items-end"
          noValidate
        >
          <div className="flex-1">
            <FormField
              id="member-email-input"
              label="Grant access by email"
              type="email"
              placeholder="operator@printshop.in"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={formError}
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="member-role-select"
              className="text-sm font-medium text-[var(--color-text-primary)]"
            >
              Role
            </label>
            <select
              id="member-role-select"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="min-h-11 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            >
              {USER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" disabled={busy}>
            Add member
          </Button>
        </form>
      )}
    </section>
  );
}
