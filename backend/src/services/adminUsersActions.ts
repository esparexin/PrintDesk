import {
  AdminUpdateUserRoleSchema,
  AdminUpdateUserStatusSchema,
  AdminUsersQuerySchema,
  SYSTEM_PLATFORM_ROLE_PRESETS,
  createPaginationMeta,
  hasPlatformPermission,
  type AdminRole,
  type AdminUserListResponse,
  type AdminUserRowDto,
  type PlatformAccessDto,
} from '@printdesk/contracts';
import {
  createConflictError,
  createForbiddenError,
  createNotFoundError,
  parseWithSchema,
} from '@printdesk/server-core';
import type { AdminRepository, AdminUserAggregate } from '../repositories/admin.repo.js';
import type { AuthRepositories } from '../repositories/interfaces.js';
import type { PlatformRbacRepository } from '../repositories/platformRbac.types.js';
import { recordPlatformAudit, toAdminUserRow } from './adminMappers.js';
import { assertNoPrivilegeEscalation } from './platformRolesActions.js';

export type AdminUsersRbacDeps = Pick<
  PlatformRbacRepository,
  | 'hasAnyPlatformAccess'
  | 'hasActiveShopMembership'
  | 'findStaffByUserId'
  | 'findRoleById'
  | 'findRoleByKey'
  | 'updateStaffRole'
  | 'removeStaffAccess'
  | 'countActiveSuperAdmins'
>;

export interface AdminUsersActionsDeps {
  adminRepos: AdminRepository;
  authRepos: Pick<AuthRepositories, 'recordAudit'>;
  platformRbacRepos?: AdminUsersRbacDeps;
  envSuperAdminEmails: readonly string[];
  now: () => Date;
}

/** Creates platform user directory, suspension, and admin RBAC assignment actions. */
export function createAdminUsersActions(deps: AdminUsersActionsDeps) {
  const normalizedEnvEmails = deps.envSuperAdminEmails
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  const envSet = new Set(normalizedEnvEmails);
  const isEnvSuperAdmin = (email: string) => envSet.has(email.trim().toLowerCase());
  const resolveEffectiveRole = (user: AdminUserAggregate): AdminRole | undefined =>
    isEnvSuperAdmin(user.email) ? 'SUPER_ADMIN' : user.adminRole;

  async function countRemainingSuperAdmins(excludeUserId: string): Promise<number> {
    const legacy = await deps.adminRepos.countActiveSuperAdmins(normalizedEnvEmails, excludeUserId);
    if (!deps.platformRbacRepos) return legacy;
    const rbac = await deps.platformRbacRepos.countActiveSuperAdmins(
      normalizedEnvEmails,
      excludeUserId,
    );
    return Math.max(legacy, rbac);
  }

  return {
    async listUsers(rawQuery: unknown): Promise<AdminUserListResponse> {
      const query = parseWithSchema(AdminUsersQuerySchema, rawQuery);
      const { items, total } = await deps.adminRepos.listUsers({
        page: query.page,
        limit: query.limit,
        ...(query.search ? { search: query.search } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.role ? { role: query.role } : {}),
        envSuperAdminEmails: normalizedEnvEmails,
      });
      return {
        items: items.map((u) => toAdminUserRow(u, isEnvSuperAdmin(u.email))),
        pagination: createPaginationMeta(query.page, query.limit, total),
      };
    },

    async updateUserStatus(
      targetUserId: string,
      actorUserId: string,
      rawInput: unknown,
      actorRole: AdminRole = 'SUPER_ADMIN',
      actorAccess?: PlatformAccessDto,
    ): Promise<AdminUserRowDto> {
      const input = parseWithSchema(AdminUpdateUserStatusSchema, rawInput);
      const current = await deps.adminRepos.findUserForAdmin(targetUserId);
      if (!current) throw createNotFoundError('User not found');

      const effectiveTargetRole = resolveEffectiveRole(current);
      const targetStaff = deps.platformRbacRepos
        ? await deps.platformRbacRepos.findStaffByUserId(current.id, normalizedEnvEmails)
        : null;
      const targetIsPlatformUser = Boolean(effectiveTargetRole || targetStaff);
      const isActorSuperAdmin = actorAccess
        ? actorAccess.roleKey === 'SUPER_ADMIN' &&
          hasPlatformPermission(actorAccess, 'platform.staff.manage')
        : actorRole === 'SUPER_ADMIN';

      if (targetIsPlatformUser && !isActorSuperAdmin) {
        throw createForbiddenError('Only a Super Admin can modify another admin account');
      }
      if (current.id === actorUserId && !input.isActive) {
        throw createConflictError('Cannot suspend your own admin account');
      }
      if (isEnvSuperAdmin(current.email) && !input.isActive) {
        throw createConflictError('Cannot suspend an environment-configured Super Admin');
      }
      if (
        !input.isActive &&
        (effectiveTargetRole === 'SUPER_ADMIN' || targetStaff?.roleKey === 'SUPER_ADMIN') &&
        (await countRemainingSuperAdmins(current.id)) < 1
      ) {
        throw createConflictError('Cannot suspend the last active Super Admin');
      }

      const updated = await deps.adminRepos.updateUserStatus({
        userId: current.id,
        isActive: input.isActive,
        now: deps.now(),
      });
      if (!updated) throw createNotFoundError('User not found');
      await recordPlatformAudit(
        deps.authRepos,
        actorUserId,
        'ADMIN_USER_STATUS_UPDATED',
        'USER',
        updated.id,
        null,
        actorAccess?.roleKey ?? actorRole,
      );
      return toAdminUserRow(updated, isEnvSuperAdmin(updated.email));
    },

    async updateUserAdminRole(
      targetUserId: string,
      actorUserId: string,
      rawInput: unknown,
      actorRole: AdminRole = 'SUPER_ADMIN',
      actorAccess?: PlatformAccessDto,
    ): Promise<AdminUserRowDto> {
      const input = parseWithSchema(AdminUpdateUserRoleSchema, rawInput);
      const current = await deps.adminRepos.findUserForAdmin(targetUserId);
      if (!current) throw createNotFoundError('User not found');

      if (current.id === actorUserId) {
        throw createConflictError('Cannot change your own admin role');
      }
      if (isEnvSuperAdmin(current.email)) {
        throw createConflictError('Environment-configured Super Admins cannot be reassigned here');
      }

      const targetStaff = deps.platformRbacRepos
        ? await deps.platformRbacRepos.findStaffByUserId(current.id, normalizedEnvEmails)
        : null;
      const targetRoleRecord =
        targetStaff?.roleId && deps.platformRbacRepos
          ? await deps.platformRbacRepos.findRoleById(targetStaff.roleId)
          : null;
      const existingPermissions = targetRoleRecord
        ? targetRoleRecord.permissions
        : current.adminRole
          ? SYSTEM_PLATFORM_ROLE_PRESETS[current.adminRole].permissions
          : [];
      const nextPermissions = input.adminRole
        ? SYSTEM_PLATFORM_ROLE_PRESETS[input.adminRole].permissions
        : [];
      if (actorAccess) {
        assertNoPrivilegeEscalation(actorAccess, existingPermissions, 'modify');
        assertNoPrivilegeEscalation(actorAccess, nextPermissions, 'grant');
      } else if (actorRole !== 'SUPER_ADMIN') {
        throw createForbiddenError('Admin permission required');
      }

      if (!current.isActive && input.adminRole !== null) {
        throw createConflictError('Reactivate the user account before assigning an admin role');
      }
      if (
        input.adminRole !== null &&
        deps.platformRbacRepos &&
        (await deps.platformRbacRepos.hasActiveShopMembership(current.id))
      ) {
        throw createConflictError(
          'Shop owners and shop operators cannot be assigned internal platform roles.',
        );
      }
      const wasSuperAdmin =
        current.adminRole === 'SUPER_ADMIN' || targetStaff?.roleKey === 'SUPER_ADMIN';
      if (wasSuperAdmin && input.adminRole !== 'SUPER_ADMIN') {
        if ((await countRemainingSuperAdmins(current.id)) < 1) {
          throw createConflictError('Cannot demote the last active Super Admin');
        }
      }

      if (targetStaff && deps.platformRbacRepos) {
        if (input.adminRole === null) {
          await deps.platformRbacRepos.removeStaffAccess(targetStaff.id, deps.now());
        } else {
          const nextRole = await deps.platformRbacRepos.findRoleByKey(input.adminRole);
          if (nextRole) {
            await deps.platformRbacRepos.updateStaffRole({
              staffId: targetStaff.id,
              roleId: nextRole.id,
              assignedByUserId: actorUserId,
            });
          }
        }
      }

      const updated = await deps.adminRepos.updateUserAdminRole({
        userId: current.id,
        adminRole: input.adminRole,
      });
      if (!updated) throw createNotFoundError('User not found');
      await recordPlatformAudit(
        deps.authRepos,
        actorUserId,
        'ADMIN_USER_ROLE_UPDATED',
        'USER',
        updated.id,
        null,
        actorAccess?.roleKey ?? actorRole,
      );
      return toAdminUserRow(updated, isEnvSuperAdmin(updated.email));
    },
  };
}
