import {
  AddShopMemberSchema,
  canInviteOrPromoteRole,
  type ShopMemberDto,
} from '@printdesk/contracts';
import { createConflictError, createNotFoundError, parseWithSchema } from '@printdesk/server-core';
import type { AuthRepositories, ShopRepositories } from '../repositories/interfaces.js';
import { requireOwnedShop, requireShopCapability } from './shopAuthz.js';

type AuditFn = (
  shopId: string,
  actorUserId: string,
  action: string,
  targetType: string,
  targetId: string,
) => Promise<void>;

export async function executeAddShopMember(
  shopRepos: ShopRepositories,
  authRepos: Pick<AuthRepositories, 'findUserByEmail'>,
  audit: AuditFn,
  shopId: string,
  actorUserId: string,
  rawInput: unknown,
): Promise<ShopMemberDto[]> {
  const shop = await requireOwnedShop(shopRepos, shopId, actorUserId);
  if (shop.archivedAt) {
    throw createConflictError('Restore the archived shop before managing members');
  }
  const input = parseWithSchema(AddShopMemberSchema, rawInput);
  const targetUser = await authRepos.findUserByEmail(input.email);
  const existing = targetUser ? await shopRepos.findMembership(shopId, targetUser.id) : null;
  if (!targetUser || !existing || !existing.isActive) {
    throw createConflictError(
      'New team members must be invited by email and accept before joining',
    );
  }
  if (existing.role !== 'OWNER' && !canInviteOrPromoteRole(input.role)) {
    throw createConflictError('Additional staff must use the OPERATOR role in V1');
  }
  if (
    existing.role === 'OWNER' &&
    input.role !== 'OWNER' &&
    (await shopRepos.countActiveOwners(shopId)) <= 1
  ) {
    throw createConflictError('Cannot demote the last shop owner');
  }
  const member = await shopRepos.upsertMembership({
    shopId,
    userId: targetUser.id,
    role: input.role,
  });
  await audit(shopId, actorUserId, 'SHOP_MEMBER_ROLE_UPDATED', 'MEMBERSHIP', member.id);
  return shopRepos.listMembersByShopId(shopId);
}

export async function executeRemoveShopMember(
  shopRepos: ShopRepositories,
  audit: AuditFn,
  shopId: string,
  actorUserId: string,
  memberId: string,
): Promise<ShopMemberDto[]> {
  await requireShopCapability(shopRepos, shopId, actorUserId, 'canManageStaff');
  const target = await shopRepos.findMembershipById(shopId, memberId);
  if (!target || !target.isActive) throw createNotFoundError('Membership not found');
  if (target.role === 'OWNER' && (await shopRepos.countActiveOwners(shopId)) <= 1) {
    throw createConflictError('Cannot remove the last shop owner');
  }
  if (!(await shopRepos.removeMembershipById(shopId, memberId))) {
    throw createNotFoundError('Membership not found');
  }
  await shopRepos.clearActiveShopOnSessions(target.userId, shopId);
  await audit(shopId, actorUserId, 'SHOP_MEMBER_REMOVED', 'MEMBERSHIP', memberId);
  return shopRepos.listMembersByShopId(shopId);
}
