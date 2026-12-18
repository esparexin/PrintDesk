'use client';

import { PLATFORM_PERMISSION_GROUPS, type PlatformPermission } from '@printdesk/contracts';
import { CheckboxField } from '../ui/CheckboxField';

export interface AdminPermissionMatrixProps {
  permissions: readonly PlatformPermission[];
  actorGranted: ReadonlySet<PlatformPermission>;
  isSuperAdmin: boolean;
  busy: boolean;
  error?: string | undefined;
  onToggle: (permission: PlatformPermission, checked: boolean) => void;
}

/** Grouped permission checkbox matrix enforcing actor privilege boundaries. */
export function AdminPermissionMatrix({
  permissions,
  actorGranted,
  isSuperAdmin,
  busy,
  error,
  onToggle,
}: AdminPermissionMatrixProps) {
  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[var(--color-text-primary)]">
          Granular Permissions ({permissions.length} selected)
        </span>
        {error && <span className="text-xs font-medium text-[var(--color-danger)]">{error}</span>}
      </div>
      {PLATFORM_PERMISSION_GROUPS.map((group) => (
        <div key={group.id} className="flex flex-col gap-1">
          <span className="text-xs font-medium text-[var(--color-text-secondary)]">
            {group.label}
          </span>
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {group.permissions.map((perm) => (
              <CheckboxField
                key={perm.key}
                label={perm.label}
                checked={permissions.includes(perm.key)}
                disabled={busy || (!isSuperAdmin && !actorGranted.has(perm.key))}
                onChange={(next) => onToggle(perm.key, next)}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
