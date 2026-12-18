import {
  ADMIN_ROLES,
  buildSystemPlatformAccess,
  SYSTEM_PLATFORM_ROLE_PRESETS,
  type AdminRole,
  type PlatformAccessDto,
  type PlatformPermission,
} from '@printdesk/contracts';
import type {
  PlatformRbacRepository,
  PlatformRoleRecord,
} from '../repositories/platformRbac.types.js';
import type { InMemoryAuthStore } from './inMemoryAuthRepo.js';
import { createInMemoryOwnerMethods } from './inMemoryPlatformOwners.js';
import { createInMemoryStaffMethods, type StoredStaff } from './inMemoryPlatformStaff.js';
import type { InMemoryShopState } from './inMemoryShopRepo.js';

const isAdminRoleKey = (v: string | undefined): v is AdminRole =>
  Boolean(v && (ADMIN_ROLES as readonly string[]).includes(v));

export function createInMemoryPlatformRbacRepo(
  store: InMemoryAuthStore,
  getShopState: () => InMemoryShopState,
  now: () => Date,
): PlatformRbacRepository {
  const roles = new Map<string, Omit<PlatformRoleRecord, 'assignedUserCount'>>();
  const staffById = new Map<string, StoredStaff>();
  let seeded = false;

  const findStaffByUser = (userId: string) =>
    [...staffById.values()].find((s) => s.userId === userId) ?? null;

  const toRoleRecord = (r: Omit<PlatformRoleRecord, 'assignedUserCount'>): PlatformRoleRecord => ({
    ...r,
    permissions: [...r.permissions],
    assignedUserCount: [...staffById.values()].filter((s) => s.roleId === r.id && s.isActive)
      .length,
  });

  const syncUserLegacyRole = (userId: string, roleId: string | null) => {
    const user = store.users.get(userId);
    const role = roleId ? roles.get(roleId) : undefined;
    if (!user) return;
    if (role && isAdminRoleKey(role.key)) user.adminRole = role.key;
    else delete user.adminRole;
  };

  const revokeSessions = (userId: string, at: Date) => {
    for (const s of store.sessions.values())
      if (s.userId === userId && !s.revokedAt) s.revokedAt = at;
  };

  async function ensureSystemRoles(): Promise<void> {
    if (seeded) return;
    const t = now();
    for (const key of ADMIN_ROLES) {
      const preset = SYSTEM_PLATFORM_ROLE_PRESETS[key];
      if (![...roles.values()].some((r) => r.key === preset.key)) {
        const id = store.nextId('prole');
        roles.set(id, {
          id,
          key: preset.key,
          name: preset.name,
          description: preset.description,
          permissions: [...preset.permissions],
          isSystem: true,
          isActive: true,
          createdAt: t,
          updatedAt: t,
        });
      }
    }
    seeded = true;
  }

  return {
    ensureSystemRoles,
    async resolveUserPlatformAccess(input): Promise<PlatformAccessDto | undefined> {
      await ensureSystemRoles();
      if (input.isSuperAdminEmail?.(input.email)) {
        const superRole = [...roles.values()].find((r) => r.key === 'SUPER_ADMIN');
        return buildSystemPlatformAccess('SUPER_ADMIN', {
          roleId: superRole?.id ?? null,
          isEnvSuperAdmin: true,
        });
      }
      const mapRole = (role: Omit<PlatformRoleRecord, 'assignedUserCount'>): PlatformAccessDto => ({
        roleId: role.id,
        roleKey: role.key,
        roleName: role.name,
        isSystemRole: role.isSystem,
        isEnvSuperAdmin: false,
        permissions: [...role.permissions],
      });
      const staff = findStaffByUser(input.userId);
      if (staff) {
        const role = staff.isActive ? roles.get(staff.roleId) : undefined;
        return role?.isActive ? mapRole(role) : undefined;
      }
      if (isAdminRoleKey(input.legacyAdminRole)) {
        const role = [...roles.values()].find((r) => r.key === input.legacyAdminRole && r.isActive);
        return role ? mapRole(role) : buildSystemPlatformAccess(input.legacyAdminRole);
      }
      return undefined;
    },
    listRoles: async () => (await ensureSystemRoles(), [...roles.values()].map(toRoleRecord)),
    findRoleById: async (roleId) => {
      await ensureSystemRoles();
      const r = roles.get(roleId);
      return r ? toRoleRecord(r) : null;
    },
    findRoleByKey: async (key) => {
      await ensureSystemRoles();
      const r = [...roles.values()].find((item) => item.key === key.trim().toUpperCase());
      return r ? toRoleRecord(r) : null;
    },
    async createRole(input) {
      await ensureSystemRoles();
      const t = now();
      const rec = {
        id: store.nextId('prole'),
        key: input.key.trim().toUpperCase(),
        name: input.name.trim(),
        description: input.description.trim(),
        permissions: [...input.permissions] as PlatformPermission[],
        isSystem: false,
        isActive: true,
        createdAt: t,
        updatedAt: t,
      };
      roles.set(rec.id, rec);
      return toRoleRecord(rec);
    },
    async updateRole(roleId, patch) {
      await ensureSystemRoles();
      const existing = roles.get(roleId);
      if (!existing) return null;
      if (patch.name !== undefined) existing.name = patch.name.trim();
      if (patch.description !== undefined) existing.description = patch.description.trim();
      if (patch.permissions !== undefined) existing.permissions = [...patch.permissions];
      if (patch.isActive !== undefined) existing.isActive = patch.isActive;
      existing.updatedAt = now();
      return toRoleRecord(existing);
    },
    async deleteRole(roleId) {
      await ensureSystemRoles();
      const existing = roles.get(roleId);
      return existing && !existing.isSystem ? roles.delete(roleId) : false;
    },
    async revokeSessionsForRole(roleId, at) {
      for (const s of staffById.values()) if (s.roleId === roleId) revokeSessions(s.userId, at);
    },
    async countActiveSuperAdmins(envEmails, excludeUserId) {
      await ensureSystemRoles();
      const envSet = new Set(envEmails.map((e) => e.trim().toLowerCase()).filter(Boolean));
      const superRole = [...roles.values()].find((r) => r.key === 'SUPER_ADMIN');
      return [...store.users.values()].filter((u) => {
        if (!u.isActive || u.id === excludeUserId) return false;
        if (envSet.has(u.email.toLowerCase())) return true;
        const staff = findStaffByUser(u.id);
        return Boolean(staff && staff.isActive && superRole && staff.roleId === superRole.id);
      }).length;
    },
    async hasActiveShopMembership(userId) {
      return [...getShopState().memberships.values()].some(
        (m) => m.userId === userId && m.isActive,
      );
    },
    async hasAnyPlatformAccess(userId, isSuperAdminEmail) {
      const user = store.users.get(userId);
      if (!user) return false;
      return Boolean(isSuperAdminEmail?.(user.email) || user.adminRole || findStaffByUser(userId));
    },
    ...createInMemoryStaffMethods(
      store,
      roles,
      staffById,
      ensureSystemRoles,
      syncUserLegacyRole,
      revokeSessions,
      now,
    ),
    ...createInMemoryOwnerMethods(store, getShopState, now),
  };
}
