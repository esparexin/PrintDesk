'use client';

import { useRef, useState, type FormEvent } from 'react';
import {
  AddShopMemberSchema,
  USER_ROLES,
  type AddShopMemberInput,
  type UserRole,
} from '@printdesk/contracts';
import { validateWithSchema } from '../../lib/validation';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';
import { SelectField } from '../ui/SelectField';

export interface MemberInviteFormProps {
  busy: boolean;
  disabled?: boolean;
  onAddMember: (input: AddShopMemberInput) => Promise<boolean>;
}

/**
 * Owner-only inline form to email a 24-hour staff invitation for OWNER or OPERATOR access.
 */
export function MemberInviteForm({ busy, disabled = false, onAddMember }: MemberInviteFormProps) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('OPERATOR');
  const [emailError, setEmailError] = useState<string | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validated = validateWithSchema(AddShopMemberSchema, { email, role });
    if (!validated.success) {
      setEmailError(validated.fieldErrors['email'] ?? validated.message);
      emailRef.current?.focus();
      return;
    }
    setEmailError(null);
    const added = await onAddMember(validated.data);
    if (added) {
      setEmail('');
      setRole('OPERATOR');
    }
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="mt-5 flex flex-col gap-4 border-t border-[var(--color-border-subtle)] pt-5 sm:flex-row sm:items-end"
      noValidate
    >
      <div className="flex-1">
        <FormField
          ref={emailRef}
          id="member-email-input"
          label="Invite staff by email (24h link)"
          type="email"
          inputMode="email"
          placeholder="operator@printshop.in"
          value={email}
          disabled={disabled || busy}
          onChange={(e) => {
            setEmail(e.target.value);
            setEmailError(null);
          }}
          error={emailError}
          required
        />
      </div>
      <SelectField
        id="member-role-select"
        label="Role"
        value={role}
        disabled={disabled || busy}
        onChange={(e) => setRole(e.target.value as UserRole)}
        options={USER_ROLES.map((r) => ({ value: r, label: r }))}
      />
      <Button type="submit" disabled={disabled || busy}>
        Send 24h invite
      </Button>
    </form>
  );
}
