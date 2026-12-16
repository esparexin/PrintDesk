import {
  ADMIN_ROLES,
  ADMIN_ROLE_LABELS,
  canAdminPerform,
  type AdminRole,
  type AdminUserRoleFilter,
  type AdminUserRowDto,
  type AdminUserStatusFilter,
  type AuthSessionResponse,
} from '@printdesk/contracts';
import type { RowActionItem } from '../components/ui/RowActions';
import type { SelectOption } from '../components/ui/SelectField';
import type { BadgeTone } from '../components/ui/StatusBadge';

/** Resolves the effective platform admin role from a session response. */
export function resolveSessionAdminRole(
  session: AuthSessionResponse | null | undefined,
): AdminRole | undefined {
  if (!session?.authenticated) return undefined;
  if (session.adminRole) return session.adminRole;
  return session.isSuperAdmin ? 'SUPER_ADMIN' : undefined;
}

/** Formats a platform admin role for compact UI display. */
export function getAdminRoleLabel(role: AdminRole): string {
  return ADMIN_ROLE_LABELS[role] ?? role;
}

/** Maps a platform admin role to its semantic badge tone. */
export function getAdminRoleTone(role: AdminRole): BadgeTone {
  if (role === 'SUPER_ADMIN') return 'accent';
  if (role === 'AUDITOR') return 'neutral';
  return 'info';
}

export const ADMIN_USER_STATUS_OPTIONS: readonly SelectOption[] = [
  { value: 'ALL', label: 'All statuses' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'SUSPENDED', label: 'Suspended' },
] satisfies ReadonlyArray<{ value: AdminUserStatusFilter; label: string }>;

export const ADMIN_USER_ROLE_FILTER_OPTIONS: readonly SelectOption[] = [
  { value: 'ALL', label: 'All roles' },
  { value: 'ADMIN_ONLY', label: 'Platform admins' },
  { value: 'OWNER', label: 'Shop owners' },
  { value: 'OPERATOR', label: 'Shop operators' },
  { value: 'NO_SHOP', label: 'Unassigned users' },
] satisfies ReadonlyArray<{ value: AdminUserRoleFilter; label: string }>;

export const ADMIN_ROLE_ASSIGN_OPTIONS: readonly SelectOption[] = [
  { value: '', label: 'No platform admin role' },
  ...ADMIN_ROLES.map((role) => ({ value: role, label: ADMIN_ROLE_LABELS[role] })),
];

/** Builds capability-aware row actions for the /admin RBAC Users table. */
export function buildAdminUserActionItems(input: {
  row: AdminUserRowDto;
  actorUserId: string;
  actorRole: AdminRole;
  busy: boolean;
  onSuspendOrReactivate: (row: AdminUserRowDto) => void;
  onEditRole: (row: AdminUserRowDto) => void;
}): RowActionItem[] {
  const { row, actorUserId, actorRole, busy } = input;
  const isSelf = row.id === actorUserId;
  const canAssignRoles = canAdminPerform(actorRole, 'canManageAdminRoles');
  const blockedAdminTarget = Boolean(row.adminRole) && !canAssignRoles;
  const actions: RowActionItem[] = [
    {
      label: row.isActive ? 'Suspend' : 'Activate',
      variant: row.isActive ? 'danger' : 'secondary',
      disabled: busy || isSelf || row.isEnvSuperAdmin || blockedAdminTarget,
      onClick: () => input.onSuspendOrReactivate(row),
    },
  ];
  if (canAssignRoles) {
    actions.push({
      label: 'Set role',
      variant: 'secondary',
      disabled: busy || isSelf || row.isEnvSuperAdmin || !row.isActive,
      onClick: () => input.onEditRole(row),
    });
  }
  return actions;
}

/** Formats a user's shop memberships as a compact single-line summary. */
export function formatUserMemberships(memberships: AdminUserRowDto['memberships']): string {
  if (memberships.length === 0) return 'None';
  return memberships
    .map((m) => `${m.shopName} (${m.role}${m.isActive ? '' : ', inactive'})`)
    .join(' · ');
}
