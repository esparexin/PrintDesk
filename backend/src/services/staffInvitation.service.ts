import {
  AcceptStaffInvitationSchema,
  AddShopMemberSchema,
  canInviteOrPromoteRole,
  STAFF_INVITATION_POLICY,
  type AcceptInvitationResponse,
  type StaffInvitationDto,
  type StaffInvitationListResponse,
} from '@printdesk/contracts';
import {
  createConflictError,
  createNotFoundError,
  generateOpaqueToken,
  parseWithSchema,
} from '@printdesk/server-core';
import type {
  AuthRepositories,
  ShopRepositories,
  StaffInvitationRepositories,
} from '../repositories/interfaces.js';
import {
  hashInviteToken,
  loadOwnedPendingInvite,
  requireActiveShopUser,
  requireOwnedShop,
  requireShopCapability,
  toInvitationDto,
} from './shopAuthz.js';
import { assertOwnerCanAddStaff, type SubscriptionGateRepo } from './subscriptionGate.js';
import type { LegalAgreementService } from './legalAgreement.service.js';
import { runWithOptionalAgreements } from './legalAgreementPolicy.js';

export type SendInvitationEmailFn = (input: {
  email: string;
  shopName: string;
  role: 'OWNER' | 'OPERATOR';
  inviteUrl: string;
  expiresInHours: number;
}) => Promise<void>;

export interface StaffInvitationServiceDeps {
  shopRepos: ShopRepositories;
  invitationRepos: StaffInvitationRepositories;
  subscriptionRepos?: SubscriptionGateRepo;
  legalAgreementService?: LegalAgreementService;
  authRepos: Pick<
    AuthRepositories,
    'findUserById' | 'findUserByEmail' | 'updateSessionActiveShop' | 'recordAudit'
  >;
  sendInvitationEmail: SendInvitationEmailFn;
  tokenSecret: string;
  appBaseUrl: string;
  now?: () => Date;
}

export interface StaffInvitationService {
  createInvitation(
    shopId: string,
    actorUserId: string,
    rawInput: unknown,
  ): Promise<StaffInvitationDto>;
  listShopInvitations(shopId: string, actorUserId: string): Promise<StaffInvitationListResponse>;
  revokeInvitation(
    shopId: string,
    actorUserId: string,
    invitationId: string,
  ): Promise<StaffInvitationListResponse>;
  listMyInvitations(userId: string): Promise<StaffInvitationListResponse>;
  acceptInvitation(
    userId: string,
    sessionId: string,
    rawInput: unknown,
  ): Promise<AcceptInvitationResponse>;
  declineInvitation(userId: string, invitationId: string): Promise<StaffInvitationListResponse>;
}

/**
 * Manages explicit 24-hour staff email invitations, acceptance, revocation, and owner audit logging.
 */
export function createStaffInvitationService(
  deps: StaffInvitationServiceDeps,
): StaffInvitationService {
  const now = deps.now ?? (() => new Date());
  const baseUrl = deps.appBaseUrl.replace(/\/+$/, '');
  const auditInvite = (shopId: string, actorUserId: string, action: string, targetId: string) =>
    deps.authRepos.recordAudit({ shopId, actorUserId, action, targetType: 'INVITATION', targetId });

  async function listPendingDtos(email: string, currentTime: Date) {
    const rows = await deps.invitationRepos.listPendingByEmail(email, currentTime);
    return { items: rows.map((r) => toInvitationDto(r, currentTime)) };
  }

  async function listShopInviteDtos(shopId: string, currentTime: Date) {
    const rows = await deps.invitationRepos.listByShop(shopId);
    return { items: rows.map((r) => toInvitationDto(r, currentTime)) };
  }

  const loadInvite = (userId: string, lookup: { token?: string; invitationId?: string }) =>
    loadOwnedPendingInvite(deps.authRepos, deps.invitationRepos, deps.tokenSecret, userId, lookup);

  return {
    async createInvitation(shopId, actorUserId, rawInput) {
      const shop = await requireOwnedShop(deps.shopRepos, shopId, actorUserId);
      if (shop.archivedAt || !shop.isActive) {
        throw createConflictError('Activate the shop before sending team invitations');
      }
      const input = parseWithSchema(AddShopMemberSchema, rawInput);
      if (!canInviteOrPromoteRole(input.role)) {
        throw createConflictError('Additional staff must use the OPERATOR role in V1');
      }
      const currentTime = now();

      const existingUser = await deps.authRepos.findUserByEmail(input.email);
      if (existingUser) {
        const member = await deps.shopRepos.findMembership(shopId, existingUser.id);
        if (member?.isActive) {
          throw createConflictError('User is already an active member of this shop');
        }
      }
      if (
        (await deps.invitationRepos.countPendingByShop(shopId, currentTime)) >=
        STAFF_INVITATION_POLICY.maxPendingPerShop
      ) {
        throw createConflictError('Too many pending invitations for this shop');
      }
      if (await deps.invitationRepos.findPendingByShopAndEmail(shopId, input.email, currentTime)) {
        throw createConflictError('A pending invitation already exists for this email');
      }
      await assertOwnerCanAddStaff(deps, shop, currentTime, true);

      const rawToken = generateOpaqueToken(32);
      const expiresAt = new Date(
        currentTime.getTime() + STAFF_INVITATION_POLICY.expiryHours * 3_600_000,
      );
      const tokenHash = hashInviteToken(rawToken, deps.tokenSecret);
      const created = await deps.invitationRepos.create({
        shopId,
        email: input.email,
        role: input.role,
        tokenHash,
        invitedByUserId: actorUserId,
        expiresAt,
      });

      try {
        const inviteUrl = `${baseUrl}/dashboard?invite=${encodeURIComponent(rawToken)}`;
        await deps.sendInvitationEmail({
          email: created.email,
          shopName: shop.name,
          role: created.role,
          inviteUrl,
          expiresInHours: STAFF_INVITATION_POLICY.expiryHours,
        });
      } catch (err) {
        await deps.invitationRepos.deletePendingById(created.id).catch(() => undefined);
        throw err;
      }

      await auditInvite(shopId, actorUserId, 'SHOP_INVITATION_CREATED', created.id);
      return toInvitationDto(created, currentTime);
    },

    async listShopInvitations(shopId, actorUserId) {
      await requireShopCapability(deps.shopRepos, shopId, actorUserId, 'canManageStaff');
      return listShopInviteDtos(shopId, now());
    },

    async revokeInvitation(shopId, actorUserId, invitationId) {
      await requireShopCapability(deps.shopRepos, shopId, actorUserId, 'canManageStaff');
      const target = await deps.invitationRepos.findById(invitationId);
      if (!target || target.shopId !== shopId) throw createNotFoundError('Invitation not found');
      const currentTime = now();
      if (!(await deps.invitationRepos.revokeById(invitationId, currentTime))) {
        throw createConflictError('Invitation is no longer pending');
      }
      await auditInvite(shopId, actorUserId, 'SHOP_INVITATION_REVOKED', invitationId);
      return listShopInviteDtos(shopId, currentTime);
    },

    async listMyInvitations(userId) {
      const user = await requireActiveShopUser(deps.authRepos, userId);
      return listPendingDtos(user.email, now());
    },

    async acceptInvitation(userId, sessionId, rawInput) {
      const input = parseWithSchema(AcceptStaffInvitationSchema, rawInput);
      const { user, inv } = await loadInvite(userId, {
        ...(input.token ? { token: input.token } : {}),
        ...(input.invitationId ? { invitationId: input.invitationId } : {}),
      });
      const currentTime = now();
      if (inv.expiresAt.getTime() <= currentTime.getTime()) {
        throw createConflictError('Invitation has expired; ask the shop owner for a new invite');
      }
      const shop = await deps.shopRepos.findShopById(inv.shopId);
      if (!shop || shop.archivedAt || !shop.isActive) {
        throw createConflictError('Shop is inactive or archived');
      }

      const existing = await deps.shopRepos.findMembership(shop.id, user.id);
      const finalRole = existing?.isActive && existing.role === 'OWNER' ? 'OWNER' : inv.role;
      if (existing?.role !== 'OWNER' && !canInviteOrPromoteRole(finalRole)) {
        throw createConflictError('Additional OWNER invitations can no longer be accepted in V1');
      }
      if (!existing?.isActive) await assertOwnerCanAddStaff(deps, shop, currentTime, false);
      await runWithOptionalAgreements(deps.legalAgreementService, {
        userId: user.id,
        shopId: shop.id,
        role: finalRole,
        acceptedDocuments: input.acceptedAgreements,
        activate: async () => {
          if (!(await deps.invitationRepos.consumeAtomically(inv.id, user.id, currentTime))) {
            throw createConflictError('Invitation is no longer available');
          }
          await deps.shopRepos.upsertMembership({
            shopId: shop.id,
            userId: user.id,
            role: finalRole,
          });
          return { shopId: shop.id, result: undefined };
        },
      });
      await deps.authRepos.updateSessionActiveShop(sessionId, shop.id);
      await auditInvite(shop.id, user.id, 'SHOP_INVITATION_ACCEPTED', inv.id);
      return {
        membership: {
          shopId: shop.id,
          shopName: shop.name,
          shopSlug: shop.slug,
          role: finalRole,
          shopActive: shop.isActive,
        },
        activeShopId: shop.id,
      };
    },

    async declineInvitation(userId, invitationId) {
      const { user, inv } = await loadInvite(userId, { invitationId });
      const currentTime = now();
      if (!(await deps.invitationRepos.revokeById(inv.id, currentTime))) {
        throw createConflictError('Invitation is no longer pending');
      }
      await auditInvite(inv.shopId, user.id, 'SHOP_INVITATION_DECLINED', inv.id);
      return listPendingDtos(user.email, currentTime);
    },
  };
}
