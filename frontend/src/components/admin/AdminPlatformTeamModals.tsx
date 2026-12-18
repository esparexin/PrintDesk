'use client';

import type { PlatformStaffDto } from '@printdesk/contracts';
import type { usePlatformStaff } from '../../hooks/usePlatformStaff';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import type { SelectOption } from '../ui/SelectField';
import { AdminOnboardStaffDialog } from './AdminOnboardStaffDialog';
import { AdminPlatformStaffDialog } from './AdminPlatformStaffDialog';

export interface AdminPlatformTeamModalsProps {
  vm: ReturnType<typeof usePlatformStaff>;
  onboardOpen: boolean;
  roleTarget: PlatformStaffDto | null;
  confirmState: { kind: 'suspend' | 'remove'; staff: PlatformStaffDto } | null;
  assignableRoles: readonly SelectOption[];
  onCloseOnboard: () => void;
  onCloseRole: () => void;
  onCloseConfirm: () => void;
}

/** Onboarding, role assignment, and suspend/remove confirmation modals for Platform Team. */
export function AdminPlatformTeamModals(props: AdminPlatformTeamModalsProps) {
  const { vm, onboardOpen, roleTarget, confirmState, assignableRoles } = props;
  const isRemove = confirmState?.kind === 'remove';

  return (
    <>
      <AdminOnboardStaffDialog
        open={onboardOpen}
        roleOptions={assignableRoles}
        busy={vm.busy}
        error={onboardOpen ? vm.error : null}
        onSubmit={vm.onboardStaff}
        onClose={props.onCloseOnboard}
      />
      <AdminPlatformStaffDialog
        staff={roleTarget}
        roleOptions={assignableRoles}
        busy={vm.busy}
        error={roleTarget ? vm.error : null}
        onSubmit={vm.changeStaffRole}
        onClose={props.onCloseRole}
      />
      <ConfirmDialog
        open={confirmState !== null}
        title={isRemove ? 'Remove platform access?' : 'Suspend platform staff?'}
        description={
          isRemove
            ? `Removing ${confirmState.staff.email} revokes Platform Admin Console access immediately.`
            : `Suspending ${confirmState?.staff.email ?? 'this staff member'} revokes active platform sessions.`
        }
        confirmLabel={isRemove ? 'Remove access' : 'Suspend staff'}
        busy={vm.busy}
        error={confirmState ? vm.error : null}
        onClose={props.onCloseConfirm}
        onConfirm={() => {
          if (!confirmState) return;
          const run = isRemove
            ? vm.removeStaff(confirmState.staff)
            : vm.toggleStaffStatus(confirmState.staff);
          void run.then((ok) => ok && props.onCloseConfirm());
        }}
      />
    </>
  );
}
