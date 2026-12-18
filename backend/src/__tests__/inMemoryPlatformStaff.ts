import type { PlatformStaffQuery } from '@printdesk/contracts';
import {
  filterAndPaginatePlatformStaff,
  type PlatformRoleRecord,
  type PlatformStaffRecord,
} from '../repositories/platformRbac.types.js';
import type { InMemoryAuthStore } from './inMemoryAuthRepo.js';

export interface StoredStaff {
  id: string;
  userId: string;
  roleId: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export function createInMemoryStaffMethods(
  store: InMemoryAuthStore,
  roles: Map<string, Omit<PlatformRoleRecord, 'assignedUserCount'>>,
  staffById: Map<string, StoredStaff>,
  ensureSystemRoles: () => Promise<void>,
  syncUserLegacyRole: (userId: string, roleId: string | null) => void,
  revokeSessions: (userId: string, at: Date) => void,
  now: () => Date,
) {
  const findStaffByUser = (userId: string) =>
    [...staffById.values()].find((s) => s.userId === userId) ?? null;

  const toStaffRecord = (s: StoredStaff, envSet: Set<string>): PlatformStaffRecord | null => {
    const user = store.users.get(s.userId);
    const role = roles.get(s.roleId);
    if (!user || !role) return null;
    return {
      id: s.id,
      userId: user.id,
      email: user.email,
      name: user.name,
      userActive: user.isActive,
      accessActive: s.isActive,
      roleId: role.id,
      roleKey: role.key,
      roleName: role.name,
      isSystemRole: role.isSystem,
      isEnvSuperAdmin: envSet.has(user.email.toLowerCase()),
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    };
  };

  return {
    async listStaff(query: PlatformStaffQuery & { envSuperAdminEmails?: readonly string[] }) {
      await ensureSystemRoles();
      const envSet = new Set((query.envSuperAdminEmails ?? []).map((e) => e.trim().toLowerCase()));
      const out = [...staffById.values()]
        .map((s) => toStaffRecord(s, envSet))
        .filter((r): r is PlatformStaffRecord => r !== null);
      const superRole = [...roles.values()].find((r) => r.key === 'SUPER_ADMIN');
      for (const u of store.users.values()) {
        if (envSet.has(u.email.toLowerCase()) && !findStaffByUser(u.id) && superRole) {
          out.push({
            id: `env:${u.id}`,
            userId: u.id,
            email: u.email,
            name: u.name,
            userActive: u.isActive,
            accessActive: u.isActive,
            roleId: superRole.id,
            roleKey: superRole.key,
            roleName: superRole.name,
            isSystemRole: true,
            isEnvSuperAdmin: true,
            createdAt: now(),
            updatedAt: now(),
          });
        }
      }
      return filterAndPaginatePlatformStaff(out, query);
    },
    findStaffById: async (staffId: string, envEmails: readonly string[] = []) => {
      await ensureSystemRoles();
      const s = staffById.get(staffId);
      return s ? toStaffRecord(s, new Set(envEmails.map((e) => e.toLowerCase()))) : null;
    },
    findStaffByUserId: async (userId: string, envEmails: readonly string[] = []) => {
      await ensureSystemRoles();
      const s = findStaffByUser(userId);
      return s ? toStaffRecord(s, new Set(envEmails.map((e) => e.toLowerCase()))) : null;
    },
    async upsertStaffAccess(input: { userId: string; roleId: string; assignedByUserId: string }) {
      await ensureSystemRoles();
      const t = now();
      let staff = findStaffByUser(input.userId);
      if (!staff) {
        staff = {
          id: store.nextId('pstaff'),
          userId: input.userId,
          roleId: input.roleId,
          isActive: true,
          createdAt: t,
          updatedAt: t,
        };
        staffById.set(staff.id, staff);
      } else {
        staff.roleId = input.roleId;
        staff.isActive = true;
        staff.updatedAt = t;
      }
      syncUserLegacyRole(input.userId, input.roleId);
      return toStaffRecord(staff, new Set())!;
    },
    async updateStaffRole(input: { staffId: string; roleId: string; assignedByUserId: string }) {
      await ensureSystemRoles();
      const staff = staffById.get(input.staffId);
      if (!staff) return null;
      staff.roleId = input.roleId;
      staff.updatedAt = now();
      syncUserLegacyRole(staff.userId, input.roleId);
      revokeSessions(staff.userId, now());
      return toStaffRecord(staff, new Set());
    },
    async updateStaffStatus(input: { staffId: string; accessActive: boolean; now: Date }) {
      await ensureSystemRoles();
      const staff = staffById.get(input.staffId);
      if (!staff) return null;
      staff.isActive = input.accessActive;
      staff.updatedAt = input.now;
      if (!input.accessActive) revokeSessions(staff.userId, input.now);
      return toStaffRecord(staff, new Set());
    },
    async removeStaffAccess(staffId: string, at: Date) {
      await ensureSystemRoles();
      const staff = staffById.get(staffId);
      if (!staff) return false;
      staffById.delete(staffId);
      syncUserLegacyRole(staff.userId, null);
      revokeSessions(staff.userId, at);
      return true;
    },
  };
}
