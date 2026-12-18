import type {
  AdminOwnersQuery,
  PlatformAccessDto,
  PlatformPermission,
  PlatformRoleDto,
  PlatformStaffDto,
  PlatformStaffQuery,
} from '@printdesk/contracts';
import { filterAndPaginate } from './admin.repo.js';

export interface PlatformRoleRecord {
  id: string;
  key: string;
  name: string;
  description: string;
  permissions: PlatformPermission[];
  isSystem: boolean;
  isActive: boolean;
  assignedUserCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreatePlatformRoleRecordInput {
  key: string;
  name: string;
  description: string;
  permissions: PlatformPermission[];
  actorUserId: string;
}

export interface UpdatePlatformRoleRecordPatch {
  name?: string | undefined;
  description?: string | undefined;
  permissions?: PlatformPermission[] | undefined;
  isActive?: boolean | undefined;
  actorUserId: string;
}

export interface PlatformStaffRecord {
  id: string;
  userId: string;
  email: string;
  name: string | null;
  userActive: boolean;
  accessActive: boolean;
  roleId: string | null;
  roleKey: string;
  roleName: string;
  isSystemRole: boolean;
  isEnvSuperAdmin: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminOwnerAggregate {
  ownerUserId: string;
  email: string;
  name: string | null;
  isActive: boolean;
  shops: Array<{
    shopId: string;
    shopName: string;
    shopSlug: string;
    isActive: boolean;
    archivedAt: Date | null;
    staffCount: number;
  }>;
  createdAt: Date;
  updatedAt: Date;
}

export interface ResolvePlatformAccessInput {
  userId: string;
  email: string;
  legacyAdminRole?: string | undefined;
  isSuperAdminEmail?: (email: string) => boolean;
}

export interface PlatformRbacRepository {
  ensureSystemRoles(): Promise<void>;
  resolveUserPlatformAccess(
    input: ResolvePlatformAccessInput,
  ): Promise<PlatformAccessDto | undefined>;
  listRoles(): Promise<PlatformRoleRecord[]>;
  findRoleById(roleId: string): Promise<PlatformRoleRecord | null>;
  findRoleByKey(key: string): Promise<PlatformRoleRecord | null>;
  createRole(input: CreatePlatformRoleRecordInput): Promise<PlatformRoleRecord>;
  updateRole(
    roleId: string,
    patch: UpdatePlatformRoleRecordPatch,
  ): Promise<PlatformRoleRecord | null>;
  deleteRole(roleId: string): Promise<boolean>;
  revokeSessionsForRole(roleId: string, now: Date): Promise<void>;
  listStaff(
    query: PlatformStaffQuery & { envSuperAdminEmails?: readonly string[] },
  ): Promise<{ items: PlatformStaffRecord[]; total: number }>;
  findStaffById(
    staffId: string,
    envSuperAdminEmails?: readonly string[],
  ): Promise<PlatformStaffRecord | null>;
  findStaffByUserId(
    userId: string,
    envSuperAdminEmails?: readonly string[],
  ): Promise<PlatformStaffRecord | null>;
  upsertStaffAccess(input: {
    userId: string;
    roleId: string;
    assignedByUserId: string;
  }): Promise<PlatformStaffRecord>;
  updateStaffRole(input: {
    staffId: string;
    roleId: string;
    assignedByUserId: string;
  }): Promise<PlatformStaffRecord | null>;
  updateStaffStatus(input: {
    staffId: string;
    accessActive: boolean;
    now: Date;
  }): Promise<PlatformStaffRecord | null>;
  removeStaffAccess(staffId: string, now: Date): Promise<boolean>;
  countActiveSuperAdmins(envEmails: readonly string[], excludeUserId?: string): Promise<number>;
  hasActiveShopMembership(userId: string): Promise<boolean>;
  hasAnyPlatformAccess(
    userId: string,
    isSuperAdminEmail?: (email: string) => boolean,
  ): Promise<boolean>;
  listShopOwners(query: AdminOwnersQuery): Promise<{ items: AdminOwnerAggregate[]; total: number }>;
  findShopOwnerById(ownerUserId: string): Promise<AdminOwnerAggregate | null>;
  updateShopOwnerStatus(input: {
    ownerUserId: string;
    isActive: boolean;
    now: Date;
  }): Promise<AdminOwnerAggregate | null>;
}

export function buildAdminOwnerAggregate(
  ownerId: string,
  user: { email: string; name: string | null; isActive: boolean; createdAt: Date; updatedAt: Date },
  shops: AdminOwnerAggregate['shops'],
): AdminOwnerAggregate {
  return {
    ownerUserId: ownerId,
    email: user.email,
    name: user.name,
    isActive: user.isActive,
    shops,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function filterAndPaginatePlatformStaff(
  records: PlatformStaffRecord[],
  query: PlatformStaffQuery,
): { items: PlatformStaffRecord[]; total: number } {
  let filtered = records;
  if (query.status === 'ACTIVE') filtered = filtered.filter((r) => r.userActive && r.accessActive);
  else if (query.status === 'SUSPENDED') {
    filtered = filtered.filter((r) => !r.userActive || !r.accessActive);
  }
  if (query.roleId) filtered = filtered.filter((r) => r.roleId === query.roleId);
  return filterAndPaginate(filtered, query, (r) => [r.email, r.name, r.roleName, r.roleKey]);
}

export function toPlatformRoleDto(rec: PlatformRoleRecord): PlatformRoleDto {
  return {
    id: rec.id,
    key: rec.key,
    name: rec.name,
    description: rec.description,
    permissions: rec.permissions,
    isSystem: rec.isSystem,
    isActive: rec.isActive,
    assignedUserCount: rec.assignedUserCount,
    createdAt: rec.createdAt.toISOString(),
    updatedAt: rec.updatedAt.toISOString(),
  };
}

export function toPlatformStaffDto(rec: PlatformStaffRecord): PlatformStaffDto {
  return {
    id: rec.id,
    userId: rec.userId,
    email: rec.email,
    name: rec.name,
    userActive: rec.userActive,
    accessActive: rec.accessActive,
    roleId: rec.roleId,
    roleKey: rec.roleKey,
    roleName: rec.roleName,
    isSystemRole: rec.isSystemRole,
    isEnvSuperAdmin: rec.isEnvSuperAdmin,
    createdAt: rec.createdAt.toISOString(),
    updatedAt: rec.updatedAt.toISOString(),
  };
}
