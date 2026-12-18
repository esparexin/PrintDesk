import { ADMIN_ROLES, SYSTEM_PLATFORM_ROLE_PRESETS } from '@printdesk/contracts';
import type { Types } from 'mongoose';
import {
  MembershipModel,
  PlatformRoleModel,
  PlatformStaffModel,
  UserModel,
  type PlatformRoleDocument,
  type UserDocument,
} from '../models/index.js';

interface PlatformSeedResult {
  seededRoleCount: number;
  backfilledCount: number;
  skippedShopMemberCount: number;
}

/**
 * Idempotently seeds system platform roles and backfills eligible legacy User.adminRole accounts
 * into PlatformStaff while skipping accounts holding active tenant shop memberships.
 */
export async function seedSystemPlatformRolesAndLegacyStaff(options?: {
  envSuperAdminEmails?: readonly string[];
}): Promise<PlatformSeedResult> {
  for (const roleKey of ADMIN_ROLES) {
    const preset = SYSTEM_PLATFORM_ROLE_PRESETS[roleKey];
    await PlatformRoleModel.updateOne(
      { key: preset.key },
      {
        $setOnInsert: {
          key: preset.key,
          name: preset.name,
          description: preset.description,
          permissions: [...preset.permissions],
          isSystem: true,
          isActive: true,
        },
      },
      { upsert: true },
    );
  }

  const envSet = new Set(
    (options?.envSuperAdminEmails ?? []).map((email) => email.trim().toLowerCase()).filter(Boolean),
  );
  const legacyAdmins = await UserModel.find({
    adminRole: { $in: [...ADMIN_ROLES] },
    deletedAt: null,
  })
    .select('_id email adminRole isActive')
    .lean<Array<Pick<UserDocument, '_id' | 'email' | 'adminRole' | 'isActive'>>>();

  let backfilledCount = 0;
  let skippedShopMemberCount = 0;
  if (legacyAdmins.length === 0) {
    return { seededRoleCount: ADMIN_ROLES.length, backfilledCount, skippedShopMemberCount };
  }

  const legacyIds = legacyAdmins.map((admin) => admin._id);
  const [roles, activeShopMemberIds] = await Promise.all([
    PlatformRoleModel.find({ key: { $in: [...ADMIN_ROLES] } }).lean<PlatformRoleDocument[]>(),
    MembershipModel.find({ userId: { $in: legacyIds }, isActive: true }).distinct(
      'userId',
    ) as Promise<Types.ObjectId[]>,
  ]);
  const shopMemberSet = new Set(activeShopMemberIds.map((id) => id.toString()));
  const roleByKey = new Map(roles.map((r) => [r.key, r._id]));

  for (const admin of legacyAdmins) {
    if (envSet.has(admin.email.trim().toLowerCase())) continue;
    if (shopMemberSet.has(admin._id.toString())) {
      skippedShopMemberCount += 1;
      continue;
    }
    const roleId = admin.adminRole ? roleByKey.get(admin.adminRole) : undefined;
    if (!roleId) continue;
    const res = await PlatformStaffModel.updateOne(
      { userId: admin._id },
      { $setOnInsert: { userId: admin._id, roleId, isActive: admin.isActive } },
      { upsert: true },
    );
    if (res.upsertedCount > 0) backfilledCount += 1;
  }

  return { seededRoleCount: ADMIN_ROLES.length, backfilledCount, skippedShopMemberCount };
}
