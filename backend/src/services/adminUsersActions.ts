import {
  AdminUpdateUserRoleSchema,
  AdminUpdateUserStatusSchema,
  AdminUsersQuerySchema,
  createPaginationMeta,
  type AdminRole,
  type AdminUserListResponse,
  type AdminUserRowDto,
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

export interface AdminUsersActionsDeps {
  adminRepos: AdminRepository;
  authRepos: Pick<AuthRepositories, 'recordAudit'>;
  platformRbacRepos?: Pick<PlatformRbacRepository, 'hasActiveShopMembership'>;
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
    ): Promise<AdminUserRowDto> {
      const input = parseWithSchema(AdminUpdateUserStatusSchema, rawInput);
      const current = await deps.adminRepos.findUserForAdmin(targetUserId);
      if (!current) throw createNotFoundError('User not found');

      const effectiveTargetRole = resolveEffectiveRole(current);
      if (effectiveTargetRole && actorRole !== 'SUPER_ADMIN') {
        throw createForbiddenError('Only a Super Admin can modify another admin account');
      }
      if (current.id === actorUserId && !input.isActive) {
        throw createConflictError('Cannot suspend your own admin account');
      }
      if (isEnvSuperAdmin(current.email) && !input.isActive) {
        throw createConflictError('Cannot suspend an environment-configured Super Admin');
      }
      if (!input.isActive && effectiveTargetRole === 'SUPER_ADMIN') {
        const remaining = await deps.adminRepos.countActiveSuperAdmins(
          normalizedEnvEmails,
          current.id,
        );
        if (remaining < 1) {
          throw createConflictError('Cannot suspend the last active Super Admin');
        }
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
        actorRole,
      );
      return toAdminUserRow(updated, isEnvSuperAdmin(updated.email));
    },

    async updateUserAdminRole(
      targetUserId: string,
      actorUserId: string,
      rawInput: unknown,
      actorRole: AdminRole = 'SUPER_ADMIN',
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
      if (current.adminRole === 'SUPER_ADMIN' && input.adminRole !== 'SUPER_ADMIN') {
        const remaining = await deps.adminRepos.countActiveSuperAdmins(
          normalizedEnvEmails,
          current.id,
        );
        if (remaining < 1) {
          throw createConflictError('Cannot demote the last active Super Admin');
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
        actorRole,
      );
      return toAdminUserRow(updated, isEnvSuperAdmin(updated.email));
    },
  };
}
