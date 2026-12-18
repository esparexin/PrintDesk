import { Types } from 'mongoose';
import {
  MembershipModel,
  PlatformRoleModel,
  PlatformStaffModel,
  SessionModel,
  UserModel,
  type PlatformRoleDocument,
  type PlatformStaffDocument,
  type UserDocument,
} from '../models/index.js';
import { countActiveUsersByOrClauses } from './adminQueries.js';
import { toOptionalObjectId } from './authMappers.js';
import {
  findMongoShopOwnerById,
  queryMongoShopOwners,
  updateMongoShopOwnerStatus,
} from './adminOwners.repo.js';
import type { PlatformRbacRepository, PlatformStaffRecord } from './platformRbac.types.js';
import { createMongoPlatformRolesHelper, isAdminRoleKey } from './platformRoles.repo.js';
import { mapPlatformStaffDoc, queryMongoPlatformStaff } from './platformStaffList.repo.js';

async function syncLegacyAdminRole(userObjId: Types.ObjectId, role: PlatformRoleDocument | null) {
  if (role && isAdminRoleKey(role.key)) {
    await UserModel.updateOne({ _id: userObjId }, { $set: { adminRole: role.key } });
  } else {
    await UserModel.updateOne({ _id: userObjId }, { $unset: { adminRole: 1 } });
  }
}

async function revokeUserSessions(userObjId: Types.ObjectId, now: Date) {
  await SessionModel.updateMany(
    { userId: userObjId, revokedAt: null },
    { $set: { revokedAt: now } },
  );
}

async function syncStaffRoleChange(
  userObjId: Types.ObjectId,
  roleObjId: Types.ObjectId,
  revokeAt?: Date,
): Promise<{ user: UserDocument | null; role: PlatformRoleDocument | null }> {
  const [user, role] = await Promise.all([
    UserModel.findById(userObjId).lean<UserDocument | null>(),
    PlatformRoleModel.findById(roleObjId).lean<PlatformRoleDocument | null>(),
  ]);
  await syncLegacyAdminRole(userObjId, role);
  if (revokeAt) await revokeUserSessions(userObjId, revokeAt);
  return { user, role };
}

export function createMongoPlatformRbacRepository(): PlatformRbacRepository {
  const rolesHelper = createMongoPlatformRolesHelper();

  async function findStaffInternal(
    filter: Record<string, unknown>,
    envEmails: readonly string[],
  ): Promise<PlatformStaffRecord | null> {
    await rolesHelper.ensureSystemRoles();
    const staff = await PlatformStaffModel.findOne(filter).lean<PlatformStaffDocument | null>();
    if (!staff) return null;
    const [user, role] = await Promise.all([
      UserModel.findOne({ _id: staff.userId, deletedAt: null }).lean<UserDocument | null>(),
      PlatformRoleModel.findById(staff.roleId).lean<PlatformRoleDocument | null>(),
    ]);
    if (!user || !role) return null;
    const envSet = new Set(envEmails.map((e) => e.trim().toLowerCase()));
    return mapPlatformStaffDoc(staff, user, role, envSet.has(user.email.toLowerCase()));
  }

  return {
    ...rolesHelper,

    async listStaff(query) {
      await rolesHelper.ensureSystemRoles();
      return queryMongoPlatformStaff(query);
    },

    findStaffById: (staffId, envEmails = []) =>
      Types.ObjectId.isValid(staffId)
        ? findStaffInternal({ _id: new Types.ObjectId(staffId) }, envEmails)
        : Promise.resolve(null),

    findStaffByUserId: (userId, envEmails = []) =>
      Types.ObjectId.isValid(userId)
        ? findStaffInternal({ userId: new Types.ObjectId(userId) }, envEmails)
        : Promise.resolve(null),

    async upsertStaffAccess(input) {
      await rolesHelper.ensureSystemRoles();
      const userObjId = new Types.ObjectId(input.userId);
      const roleObjId = new Types.ObjectId(input.roleId);
      const doc = await PlatformStaffModel.findOneAndUpdate(
        { userId: userObjId },
        {
          $set: {
            roleId: roleObjId,
            isActive: true,
            assignedByUserId: toOptionalObjectId(input.assignedByUserId),
            revokedAt: null,
          },
        },
        { upsert: true, returnDocument: 'after' },
      ).lean<PlatformStaffDocument>();
      const { user, role } = await syncStaffRoleChange(userObjId, roleObjId);
      if (!user || !role) throw new Error('Platform staff user or role not found');
      return mapPlatformStaffDoc(doc, user, role, false);
    },

    async updateStaffRole(input) {
      await rolesHelper.ensureSystemRoles();
      if (!Types.ObjectId.isValid(input.staffId) || !Types.ObjectId.isValid(input.roleId))
        return null;
      const roleObjId = new Types.ObjectId(input.roleId);
      const doc = await PlatformStaffModel.findByIdAndUpdate(
        input.staffId,
        {
          $set: { roleId: roleObjId, assignedByUserId: toOptionalObjectId(input.assignedByUserId) },
        },
        { returnDocument: 'after' },
      ).lean<PlatformStaffDocument | null>();
      if (!doc) return null;
      await syncStaffRoleChange(doc.userId, roleObjId, new Date());
      return findStaffInternal({ _id: doc._id }, []);
    },

    async updateStaffStatus(input) {
      await rolesHelper.ensureSystemRoles();
      if (!Types.ObjectId.isValid(input.staffId)) return null;
      const doc = await PlatformStaffModel.findByIdAndUpdate(
        input.staffId,
        {
          $set: { isActive: input.accessActive, revokedAt: input.accessActive ? null : input.now },
        },
        { returnDocument: 'after' },
      ).lean<PlatformStaffDocument | null>();
      if (!doc) return null;
      if (!input.accessActive) await revokeUserSessions(doc.userId, input.now);
      return findStaffInternal({ _id: doc._id }, []);
    },

    async removeStaffAccess(staffId, now) {
      await rolesHelper.ensureSystemRoles();
      if (!Types.ObjectId.isValid(staffId)) return false;
      const existing = await PlatformStaffModel.findById(
        staffId,
      ).lean<PlatformStaffDocument | null>();
      if (!existing) return false;
      await Promise.all([
        PlatformStaffModel.deleteOne({ _id: existing._id }),
        UserModel.updateOne({ _id: existing.userId }, { $unset: { adminRole: 1 } }),
        revokeUserSessions(existing.userId, now),
      ]);
      return true;
    },

    async countActiveSuperAdmins(envEmails, excludeUserId) {
      await rolesHelper.ensureSystemRoles();
      const superRole = await PlatformRoleModel.findOne({ key: 'SUPER_ADMIN', isActive: true })
        .select('_id')
        .lean<{ _id: Types.ObjectId } | null>();
      const staffDocs = superRole
        ? await PlatformStaffModel.find({ roleId: superRole._id, isActive: true })
            .select('userId')
            .lean<Array<Pick<PlatformStaffDocument, 'userId'>>>()
        : [];
      const activeUserIds = staffDocs.map((s) => s.userId);
      const normalizedEnv = envEmails.map((e) => e.trim().toLowerCase()).filter(Boolean);
      const orClauses: Array<Record<string, unknown>> = [];
      if (activeUserIds.length > 0) orClauses.push({ _id: { $in: activeUserIds } });
      if (normalizedEnv.length > 0) orClauses.push({ email: { $in: normalizedEnv } });
      return countActiveUsersByOrClauses(orClauses, excludeUserId);
    },

    async hasActiveShopMembership(userId) {
      if (!Types.ObjectId.isValid(userId)) return false;
      return (
        (await MembershipModel.countDocuments({
          userId: new Types.ObjectId(userId),
          isActive: true,
        })) > 0
      );
    },

    async hasAnyPlatformAccess(userId, isSuperAdminEmail) {
      if (!Types.ObjectId.isValid(userId)) return false;
      const user = await UserModel.findById(userId)
        .select('email adminRole')
        .lean<Pick<UserDocument, 'email' | 'adminRole'> | null>();
      if (!user) return false;
      if (isSuperAdminEmail?.(user.email) || user.adminRole) return true;
      return (await PlatformStaffModel.countDocuments({ userId: new Types.ObjectId(userId) })) > 0;
    },

    listShopOwners: queryMongoShopOwners,
    findShopOwnerById: findMongoShopOwnerById,
    updateShopOwnerStatus: updateMongoShopOwnerStatus,
  };
}
