import {
  ADMIN_ROLES,
  buildSystemPlatformAccess,
  type AdminRole,
  type PlatformAccessDto,
} from '@printdesk/contracts';
import { Types } from 'mongoose';
import {
  PlatformRoleModel,
  PlatformStaffModel,
  SessionModel,
  type PlatformRoleDocument,
  type PlatformStaffDocument,
} from '../models/index.js';
import type {
  CreatePlatformRoleRecordInput,
  PlatformRoleRecord,
  ResolvePlatformAccessInput,
  UpdatePlatformRoleRecordPatch,
} from './platformRbac.types.js';
import { seedSystemPlatformRolesAndLegacyStaff } from './platformRoleSeed.repo.js';

export function isAdminRoleKey(value: string | undefined): value is AdminRole {
  return Boolean(value && (ADMIN_ROLES as readonly string[]).includes(value));
}

export function mapRoleDoc(doc: PlatformRoleDocument, assignedUserCount = 0): PlatformRoleRecord {
  return {
    id: doc._id.toString(),
    key: doc.key,
    name: doc.name,
    description: doc.description,
    permissions: [...doc.permissions],
    isSystem: doc.isSystem,
    isActive: doc.isActive,
    assignedUserCount,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function toAccessDto(role: PlatformRoleDocument): PlatformAccessDto {
  return {
    roleId: role._id.toString(),
    roleKey: role.key,
    roleName: role.name,
    isSystemRole: role.isSystem,
    isEnvSuperAdmin: false,
    permissions: [...role.permissions],
  };
}

export function createMongoPlatformRolesHelper() {
  let systemSeeded = false;
  let cachedSuperAdminRoleId: string | null = null;

  async function ensureSystemRoles(): Promise<void> {
    if (systemSeeded) return;
    await seedSystemPlatformRolesAndLegacyStaff();
    systemSeeded = true;
  }

  async function toRoleWithCount(
    doc: PlatformRoleDocument | null,
  ): Promise<PlatformRoleRecord | null> {
    if (!doc) return null;
    const count = await PlatformStaffModel.countDocuments({ roleId: doc._id, isActive: true });
    return mapRoleDoc(doc, count);
  }

  return {
    ensureSystemRoles,

    async resolveUserPlatformAccess(
      input: ResolvePlatformAccessInput,
    ): Promise<PlatformAccessDto | undefined> {
      if (input.isSuperAdminEmail?.(input.email)) {
        if (!cachedSuperAdminRoleId) {
          const superRole = await PlatformRoleModel.findOne({ key: 'SUPER_ADMIN' })
            .select('_id')
            .lean<{ _id: Types.ObjectId } | null>();
          if (superRole) cachedSuperAdminRoleId = superRole._id.toString();
        }
        return buildSystemPlatformAccess('SUPER_ADMIN', {
          roleId: cachedSuperAdminRoleId,
          isEnvSuperAdmin: true,
        });
      }
      if (!Types.ObjectId.isValid(input.userId)) return undefined;
      const staff = await PlatformStaffModel.findOne({
        userId: new Types.ObjectId(input.userId),
      }).lean<PlatformStaffDocument | null>();
      if (staff) {
        if (!staff.isActive) return undefined;
        const role = await PlatformRoleModel.findOne({
          _id: staff.roleId,
          isActive: true,
        }).lean<PlatformRoleDocument | null>();
        return role ? toAccessDto(role) : undefined;
      }
      if (isAdminRoleKey(input.legacyAdminRole)) {
        const role = await PlatformRoleModel.findOne({
          key: input.legacyAdminRole,
          isActive: true,
        }).lean<PlatformRoleDocument | null>();
        return role ? toAccessDto(role) : buildSystemPlatformAccess(input.legacyAdminRole);
      }
      return undefined;
    },

    async listRoles(): Promise<PlatformRoleRecord[]> {
      await ensureSystemRoles();
      const [roles, counts] = await Promise.all([
        PlatformRoleModel.find({})
          .sort({ isSystem: -1, createdAt: 1 })
          .lean<PlatformRoleDocument[]>(),
        PlatformStaffModel.aggregate<{ _id: Types.ObjectId; count: number }>([
          { $match: { isActive: true } },
          { $group: { _id: '$roleId', count: { $sum: 1 } } },
        ]),
      ]);
      const countMap = new Map(counts.map((c) => [c._id.toString(), c.count]));
      return roles.map((r) => mapRoleDoc(r, countMap.get(r._id.toString()) ?? 0));
    },

    async findRoleById(roleId: string): Promise<PlatformRoleRecord | null> {
      await ensureSystemRoles();
      if (!Types.ObjectId.isValid(roleId)) return null;
      return toRoleWithCount(
        await PlatformRoleModel.findById(roleId).lean<PlatformRoleDocument | null>(),
      );
    },

    async findRoleByKey(key: string): Promise<PlatformRoleRecord | null> {
      await ensureSystemRoles();
      return toRoleWithCount(
        await PlatformRoleModel.findOne({
          key: key.trim().toUpperCase(),
        }).lean<PlatformRoleDocument | null>(),
      );
    },

    async createRole(input: CreatePlatformRoleRecordInput): Promise<PlatformRoleRecord> {
      await ensureSystemRoles();
      const actorObjId = Types.ObjectId.isValid(input.actorUserId)
        ? new Types.ObjectId(input.actorUserId)
        : null;
      const doc = await PlatformRoleModel.create({
        key: input.key.trim().toUpperCase(),
        name: input.name.trim(),
        description: input.description.trim(),
        permissions: [...input.permissions],
        isSystem: false,
        isActive: true,
        createdByUserId: actorObjId,
        updatedByUserId: actorObjId,
      });
      return mapRoleDoc(doc, 0);
    },

    async updateRole(
      roleId: string,
      patch: UpdatePlatformRoleRecordPatch,
    ): Promise<PlatformRoleRecord | null> {
      await ensureSystemRoles();
      if (!Types.ObjectId.isValid(roleId)) return null;
      const setFields: Record<string, unknown> = {
        updatedByUserId: Types.ObjectId.isValid(patch.actorUserId)
          ? new Types.ObjectId(patch.actorUserId)
          : null,
      };
      if (patch.name !== undefined) setFields.name = patch.name.trim();
      if (patch.description !== undefined) setFields.description = patch.description.trim();
      if (patch.permissions !== undefined) setFields.permissions = [...patch.permissions];
      if (patch.isActive !== undefined) setFields.isActive = patch.isActive;
      const updated = await PlatformRoleModel.findByIdAndUpdate(
        roleId,
        { $set: setFields },
        { returnDocument: 'after' },
      ).lean<PlatformRoleDocument | null>();
      return toRoleWithCount(updated);
    },

    async deleteRole(roleId: string): Promise<boolean> {
      await ensureSystemRoles();
      if (!Types.ObjectId.isValid(roleId)) return false;
      const res = await PlatformRoleModel.deleteOne({
        _id: new Types.ObjectId(roleId),
        isSystem: false,
      });
      return res.deletedCount > 0;
    },

    async revokeSessionsForRole(roleId: string, now: Date): Promise<void> {
      if (!Types.ObjectId.isValid(roleId)) return;
      const staffDocs = await PlatformStaffModel.find({ roleId: new Types.ObjectId(roleId) })
        .select('userId')
        .lean<Array<Pick<PlatformStaffDocument, 'userId'>>>();
      if (staffDocs.length === 0) return;
      await SessionModel.updateMany(
        { userId: { $in: staffDocs.map((s) => s.userId) }, revokedAt: null },
        { $set: { revokedAt: now } },
      );
    },
  };
}
