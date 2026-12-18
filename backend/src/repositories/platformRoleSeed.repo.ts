import { ADMIN_ROLES, SYSTEM_PLATFORM_ROLE_PRESETS } from '@printdesk/contracts';
import {
  PlatformRoleModel,
  PlatformStaffModel,
  UserModel,
  type PlatformRoleDocument,
  type UserDocument,
} from '../models/index.js';

export async function seedSystemPlatformRolesAndLegacyStaff(): Promise<void> {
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
  const legacyAdmins = await UserModel.find({
    adminRole: { $in: [...ADMIN_ROLES] },
    deletedAt: null,
  })
    .select('_id adminRole isActive')
    .lean<Array<Pick<UserDocument, '_id' | 'adminRole' | 'isActive'>>>();

  if (legacyAdmins.length > 0) {
    const roles = await PlatformRoleModel.find({ key: { $in: [...ADMIN_ROLES] } }).lean<
      PlatformRoleDocument[]
    >();
    const roleByKey = new Map(roles.map((r) => [r.key, r._id]));
    for (const admin of legacyAdmins) {
      const roleId = admin.adminRole ? roleByKey.get(admin.adminRole) : undefined;
      if (!roleId) continue;
      await PlatformStaffModel.updateOne(
        { userId: admin._id },
        { $setOnInsert: { userId: admin._id, roleId, isActive: admin.isActive } },
        { upsert: true },
      );
    }
  }
}
