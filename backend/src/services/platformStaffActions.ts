import {
  OnboardPlatformStaffSchema,
  PlatformStaffQuerySchema,
  UpdatePlatformStaffRoleSchema,
  UpdatePlatformStaffStatusSchema,
  createPaginationMeta,
  hasPlatformPermission,
  type PlatformAccessDto,
  type PlatformStaffDto,
  type PlatformStaffListResponse,
} from '@printdesk/contracts';
import {
  createConflictError,
  createForbiddenError,
  createNotFoundError,
  parseWithSchema,
} from '@printdesk/server-core';
import {
  toPlatformStaffDto,
  type AuthRepositories,
  type PlatformRbacRepository,
  type PlatformStaffRecord,
} from '../repositories/index.js';
import { requireAssignablePlatformRole, type PlatformRbacAuditFn } from './platformRolesActions.js';

export function createPlatformStaffActions(deps: {
  platformRbacRepos: PlatformRbacRepository;
  authRepos: Pick<AuthRepositories, 'findOrCreateUserByEmail' | 'updateUserName'>;
  envEmails: readonly string[];
  now: () => Date;
  audit: PlatformRbacAuditFn;
}) {
  const envSet = new Set(deps.envEmails);

  async function assertNotLastSuperAdmin(roleKey: string, excludeUserId: string, message: string) {
    if (roleKey !== 'SUPER_ADMIN') return;
    if ((await deps.platformRbacRepos.countActiveSuperAdmins(deps.envEmails, excludeUserId)) < 1) {
      throw createConflictError(message);
    }
  }

  async function loadMutableTarget(
    staffId: string,
    actorUserId: string,
    actorAccess: PlatformAccessDto | undefined,
    actionLabel: string,
    selfMessage: string,
    envMessage: string,
  ): Promise<PlatformStaffRecord> {
    const target = await deps.platformRbacRepos.findStaffById(staffId, deps.envEmails);
    if (!target) throw createNotFoundError('Platform team member not found');
    if (target.userId === actorUserId) throw createConflictError(selfMessage);
    if (target.isEnvSuperAdmin) throw createConflictError(envMessage);
    if (target.roleId) {
      await requireAssignablePlatformRole(
        deps.platformRbacRepos,
        target.roleId,
        actorAccess,
        actionLabel,
      );
    }
    return target;
  }

  return {
    async listStaff(rawQuery: unknown): Promise<PlatformStaffListResponse> {
      const query = parseWithSchema(PlatformStaffQuerySchema, rawQuery);
      const { items, total } = await deps.platformRbacRepos.listStaff({
        ...query,
        envSuperAdminEmails: deps.envEmails,
      });
      return {
        items: items.map(toPlatformStaffDto),
        pagination: createPaginationMeta(query.page, query.limit, total),
      };
    },

    async onboardStaff(
      actorUserId: string,
      actorAccess: PlatformAccessDto | undefined,
      rawInput: unknown,
    ): Promise<PlatformStaffDto> {
      const input = parseWithSchema(OnboardPlatformStaffSchema, rawInput);
      const role = await requireAssignablePlatformRole(
        deps.platformRbacRepos,
        input.roleId,
        actorAccess,
        'assign',
      );
      if (envSet.has(input.email)) {
        throw createConflictError('Environment Super Admins already hold full platform access');
      }
      const user = await deps.authRepos.findOrCreateUserByEmail(input.email);
      if (!user.isActive) {
        throw createConflictError('User account is suspended and cannot be onboarded');
      }
      if (await deps.platformRbacRepos.hasActiveShopMembership(user.id)) {
        throw createConflictError(
          'Shop owners and shop operators cannot be assigned internal platform roles. Use a separate internal account.',
        );
      }
      if (await deps.platformRbacRepos.findStaffByUserId(user.id, deps.envEmails)) {
        throw createConflictError(
          'User is already on the Platform Team; update their role instead',
        );
      }
      if (input.name && !user.name) await deps.authRepos.updateUserName(user.id, input.name);
      const created = await deps.platformRbacRepos.upsertStaffAccess({
        userId: user.id,
        roleId: role.id,
        assignedByUserId: actorUserId,
      });
      await deps.audit(
        actorUserId,
        actorAccess,
        'PLATFORM_STAFF_ONBOARDED',
        'PLATFORM_STAFF',
        created.id,
      );
      return toPlatformStaffDto(created);
    },

    async updateStaffRole(
      staffId: string,
      actorUserId: string,
      actorAccess: PlatformAccessDto | undefined,
      rawInput: unknown,
    ): Promise<PlatformStaffDto> {
      const input = parseWithSchema(UpdatePlatformStaffRoleSchema, rawInput);
      const target = await loadMutableTarget(
        staffId,
        actorUserId,
        actorAccess,
        'modify',
        'Cannot change your own platform role',
        'Environment Super Admins cannot be reassigned here',
      );
      const nextRole = await requireAssignablePlatformRole(
        deps.platformRbacRepos,
        input.roleId,
        actorAccess,
        'assign',
      );
      if (target.roleKey === 'SUPER_ADMIN' && nextRole.key !== 'SUPER_ADMIN') {
        await assertNotLastSuperAdmin(
          target.roleKey,
          target.userId,
          'Cannot demote the last active Super Admin',
        );
      }
      const updated = await deps.platformRbacRepos.updateStaffRole({
        staffId: target.id,
        roleId: nextRole.id,
        assignedByUserId: actorUserId,
      });
      if (!updated) throw createNotFoundError('Platform team member not found');
      await deps.audit(
        actorUserId,
        actorAccess,
        'PLATFORM_STAFF_ROLE_UPDATED',
        'PLATFORM_STAFF',
        updated.id,
      );
      return toPlatformStaffDto(updated);
    },

    async updateStaffStatus(
      staffId: string,
      actorUserId: string,
      actorAccess: PlatformAccessDto | undefined,
      rawInput: unknown,
    ): Promise<PlatformStaffDto> {
      const input = parseWithSchema(UpdatePlatformStaffStatusSchema, rawInput);
      const target = await loadMutableTarget(
        staffId,
        actorUserId,
        actorAccess,
        'manage',
        'Cannot suspend your own platform access',
        'Environment Super Admins cannot be suspended here',
      );
      if (!input.accessActive) {
        await assertNotLastSuperAdmin(
          target.roleKey,
          target.userId,
          'Cannot suspend the last active Super Admin',
        );
      }
      const updated = await deps.platformRbacRepos.updateStaffStatus({
        staffId: target.id,
        accessActive: input.accessActive,
        now: deps.now(),
      });
      if (!updated) throw createNotFoundError('Platform team member not found');
      await deps.audit(
        actorUserId,
        actorAccess,
        'PLATFORM_STAFF_STATUS_UPDATED',
        'PLATFORM_STAFF',
        updated.id,
      );
      return toPlatformStaffDto(updated);
    },

    async removeStaff(
      staffId: string,
      actorUserId: string,
      actorAccess: PlatformAccessDto | undefined,
    ): Promise<{ removed: true; staffId: string }> {
      if (!hasPlatformPermission(actorAccess, 'platform.staff.manage')) {
        throw createForbiddenError('Admin permission required');
      }
      const target = await loadMutableTarget(
        staffId,
        actorUserId,
        actorAccess,
        'remove',
        'Cannot remove your own platform access',
        'Environment Super Admins cannot be removed here',
      );
      await assertNotLastSuperAdmin(
        target.roleKey,
        target.userId,
        'Cannot remove the last active Super Admin',
      );
      await deps.platformRbacRepos.removeStaffAccess(target.id, deps.now());
      await deps.audit(
        actorUserId,
        actorAccess,
        'PLATFORM_STAFF_REMOVED',
        'PLATFORM_STAFF',
        target.id,
      );
      return { removed: true, staffId: target.id };
    },
  };
}
