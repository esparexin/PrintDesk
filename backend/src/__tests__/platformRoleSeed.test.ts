import { Types } from 'mongoose';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_ROLES } from '@printdesk/contracts';
import {
  MembershipModel,
  PlatformRoleModel,
  PlatformStaffModel,
  UserModel,
} from '../models/index.js';
import { seedSystemPlatformRolesAndLegacyStaff } from '../repositories/platformRoleSeed.repo.js';

describe('Platform RBAC system role seeding and tenant-safe legacy backfill', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('seeds all system roles and skips legacy adminRole accounts holding active shop memberships', async () => {
    const internalId = new Types.ObjectId();
    const shopOwnerId = new Types.ObjectId();
    const supportRoleId = new Types.ObjectId();
    const billingRoleId = new Types.ObjectId();

    const roleUpserts: string[] = [];
    vi.spyOn(PlatformRoleModel, 'updateOne').mockImplementation(((filter: { key: string }) => {
      roleUpserts.push(filter.key);
      return Promise.resolve({ acknowledged: true }) as never;
    }) as never);

    vi.spyOn(UserModel, 'find').mockReturnValue({
      select: () => ({
        lean: async () => [
          {
            _id: internalId,
            email: 'support@palnadu.dev',
            adminRole: 'SUPPORT_ADMIN',
            isActive: true,
          },
          {
            _id: shopOwnerId,
            email: 'owner@shop.test',
            adminRole: 'BILLING_ADMIN',
            isActive: true,
          },
        ],
      }),
    } as never);

    vi.spyOn(PlatformRoleModel, 'find').mockReturnValue({
      lean: async () => [
        { _id: supportRoleId, key: 'SUPPORT_ADMIN' },
        { _id: billingRoleId, key: 'BILLING_ADMIN' },
      ],
    } as never);

    vi.spyOn(MembershipModel, 'find').mockReturnValue({
      distinct: async () => [shopOwnerId],
    } as never);

    const staffUpserts: string[] = [];
    vi.spyOn(PlatformStaffModel, 'updateOne').mockImplementation(((filter: {
      userId: Types.ObjectId;
    }) => {
      staffUpserts.push(filter.userId.toString());
      return Promise.resolve({ upsertedCount: 1 }) as never;
    }) as never);

    const result = await seedSystemPlatformRolesAndLegacyStaff({
      envSuperAdminEmails: ['founder@palnadu.dev'],
    });

    expect(roleUpserts).toEqual([...ADMIN_ROLES]);
    expect(result).toEqual({
      seededRoleCount: ADMIN_ROLES.length,
      backfilledCount: 1,
      skippedShopMemberCount: 1,
    });
    expect(staffUpserts).toEqual([internalId.toString()]);
  });
});
