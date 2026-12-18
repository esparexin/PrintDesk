import type { PlatformStaffQuery } from '@printdesk/contracts';
import {
  PlatformRoleModel,
  PlatformStaffModel,
  UserModel,
  type PlatformRoleDocument,
  type PlatformStaffDocument,
  type UserDocument,
} from '../models/index.js';
import { filterAndPaginatePlatformStaff, type PlatformStaffRecord } from './platformRbac.types.js';

export function mapPlatformStaffDoc(
  staff: PlatformStaffDocument,
  user: UserDocument,
  role: PlatformRoleDocument,
  isEnvSuperAdmin: boolean,
): PlatformStaffRecord {
  return {
    id: staff._id.toString(),
    userId: user._id.toString(),
    email: user.email,
    name: user.name,
    userActive: user.isActive,
    accessActive: staff.isActive,
    roleId: role._id.toString(),
    roleKey: role.key,
    roleName: role.name,
    isSystemRole: role.isSystem,
    isEnvSuperAdmin,
    createdAt: staff.createdAt,
    updatedAt: staff.updatedAt,
  };
}

export async function queryMongoPlatformStaff(
  query: PlatformStaffQuery & { envSuperAdminEmails?: readonly string[] },
): Promise<{ items: PlatformStaffRecord[]; total: number }> {
  const envEmails = (query.envSuperAdminEmails ?? []).map((e) => e.trim().toLowerCase());
  const envSet = new Set(envEmails);
  const [staffDocs, roles] = await Promise.all([
    PlatformStaffModel.find({}).sort({ createdAt: -1 }).lean<PlatformStaffDocument[]>(),
    PlatformRoleModel.find({}).lean<PlatformRoleDocument[]>(),
  ]);
  const roleById = new Map(roles.map((r) => [r._id.toString(), r]));
  const users = await UserModel.find({
    deletedAt: null,
    $or: [
      { _id: { $in: staffDocs.map((s) => s.userId) } },
      ...(envEmails.length ? [{ email: { $in: envEmails } }] : []),
    ],
  }).lean<UserDocument[]>();
  const userById = new Map(users.map((u) => [u._id.toString(), u]));
  const staffByUserId = new Map(staffDocs.map((s) => [s.userId.toString(), s]));
  const superRole = roles.find((r) => r.key === 'SUPER_ADMIN');

  const allRecords: PlatformStaffRecord[] = [];
  for (const s of staffDocs) {
    const user = userById.get(s.userId.toString());
    const role = roleById.get(s.roleId.toString());
    if (user && role) {
      allRecords.push(mapPlatformStaffDoc(s, user, role, envSet.has(user.email.toLowerCase())));
    }
  }
  for (const u of users) {
    if (envSet.has(u.email.toLowerCase()) && !staffByUserId.has(u._id.toString()) && superRole) {
      allRecords.push({
        id: `env:${u._id.toString()}`,
        userId: u._id.toString(),
        email: u.email,
        name: u.name,
        userActive: u.isActive,
        accessActive: u.isActive,
        roleId: superRole._id.toString(),
        roleKey: superRole.key,
        roleName: superRole.name,
        isSystemRole: true,
        isEnvSuperAdmin: true,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
      });
    }
  }

  return filterAndPaginatePlatformStaff(allRecords, query);
}
