import {
  CreatePlatformRoleSchema,
  UpdatePlatformRoleSchema,
  type PlatformAccessDto,
  type PlatformPermission,
  type PlatformRoleDto,
} from '@printdesk/contracts';
import {
  createConflictError,
  createForbiddenError,
  createNotFoundError,
  parseWithSchema,
} from '@printdesk/server-core';
import {
  toPlatformRoleDto,
  type PlatformRbacRepository,
  type PlatformRoleRecord,
} from '../repositories/index.js';

export function assertNoPrivilegeEscalation(
  actorAccess: PlatformAccessDto | undefined,
  targetPermissions: readonly PlatformPermission[],
  actionLabel: string,
) {
  if (!actorAccess) throw createForbiddenError('Admin permission required');
  if (actorAccess.isEnvSuperAdmin || actorAccess.roleKey === 'SUPER_ADMIN') return;
  const actorSet = new Set(actorAccess.permissions);
  const missing = targetPermissions.filter((perm) => !actorSet.has(perm));
  if (missing.length > 0) {
    throw createForbiddenError(
      `Cannot ${actionLabel} permissions beyond your own platform role (${missing.join(', ')})`,
    );
  }
}

export async function requireAssignablePlatformRole(
  repos: Pick<PlatformRbacRepository, 'findRoleById'>,
  roleId: string,
  actorAccess: PlatformAccessDto | undefined,
  label: string,
): Promise<PlatformRoleRecord> {
  const role = await repos.findRoleById(roleId);
  if (!role) throw createNotFoundError('Platform role not found');
  if (!role.isActive) throw createConflictError('Selected platform role is inactive');
  assertNoPrivilegeEscalation(actorAccess, role.permissions, label);
  return role;
}

export type PlatformRbacAuditFn = (
  actorUserId: string,
  actorAccess: PlatformAccessDto | undefined,
  action: string,
  targetType: 'PLATFORM_ROLE' | 'PLATFORM_STAFF',
  targetId: string,
) => Promise<void>;

export function createPlatformRolesActions(deps: {
  platformRbacRepos: PlatformRbacRepository;
  now: () => Date;
  audit: PlatformRbacAuditFn;
}) {
  return {
    async listRoles() {
      return { items: (await deps.platformRbacRepos.listRoles()).map(toPlatformRoleDto) };
    },

    async createRole(
      actorUserId: string,
      actorAccess: PlatformAccessDto | undefined,
      rawInput: unknown,
    ): Promise<PlatformRoleDto> {
      const input = parseWithSchema(CreatePlatformRoleSchema, rawInput);
      assertNoPrivilegeEscalation(actorAccess, input.permissions, 'grant');
      if (await deps.platformRbacRepos.findRoleByKey(input.key)) {
        throw createConflictError(`A platform role with key ${input.key} already exists`);
      }
      const created = await deps.platformRbacRepos.createRole({ ...input, actorUserId });
      await deps.audit(
        actorUserId,
        actorAccess,
        'PLATFORM_ROLE_CREATED',
        'PLATFORM_ROLE',
        created.id,
      );
      return toPlatformRoleDto(created);
    },

    async updateRole(
      roleId: string,
      actorUserId: string,
      actorAccess: PlatformAccessDto | undefined,
      rawInput: unknown,
    ): Promise<PlatformRoleDto> {
      const input = parseWithSchema(UpdatePlatformRoleSchema, rawInput);
      const existing = await deps.platformRbacRepos.findRoleById(roleId);
      if (!existing) throw createNotFoundError('Platform role not found');
      if (existing.key === 'SUPER_ADMIN') {
        if (input.isActive === false) {
          throw createConflictError('Cannot deactivate the Super Admin system role');
        }
        if (
          input.permissions &&
          existing.permissions.some((perm) => !input.permissions!.includes(perm))
        ) {
          throw createConflictError(
            'The Super Admin system role must retain full platform permissions',
          );
        }
      }
      assertNoPrivilegeEscalation(actorAccess, existing.permissions, 'modify');
      if (input.permissions) assertNoPrivilegeEscalation(actorAccess, input.permissions, 'grant');
      const updated = await deps.platformRbacRepos.updateRole(roleId, { ...input, actorUserId });
      if (!updated) throw createNotFoundError('Platform role not found');
      if (input.permissions !== undefined || input.isActive !== undefined) {
        await deps.platformRbacRepos.revokeSessionsForRole(roleId, deps.now());
      }
      await deps.audit(
        actorUserId,
        actorAccess,
        'PLATFORM_ROLE_UPDATED',
        'PLATFORM_ROLE',
        updated.id,
      );
      return toPlatformRoleDto(updated);
    },

    async deleteRole(
      roleId: string,
      actorUserId: string,
      actorAccess: PlatformAccessDto | undefined,
    ): Promise<{ deleted: true; roleId: string }> {
      const existing = await deps.platformRbacRepos.findRoleById(roleId);
      if (!existing) throw createNotFoundError('Platform role not found');
      if (existing.isSystem) throw createConflictError('System platform roles cannot be deleted');
      if (existing.assignedUserCount > 0) {
        throw createConflictError('Reassign or remove staff from this role before deleting it');
      }
      assertNoPrivilegeEscalation(actorAccess, existing.permissions, 'delete');
      await deps.platformRbacRepos.deleteRole(roleId);
      await deps.audit(actorUserId, actorAccess, 'PLATFORM_ROLE_DELETED', 'PLATFORM_ROLE', roleId);
      return { deleted: true, roleId };
    },
  };
}
