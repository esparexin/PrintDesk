import {
  canRegisterOwnedShop,
  CreateShopSchema,
  ShopActivityQuerySchema,
  ShopSlugSchema,
  UpdateShopSchema,
  type DeleteShopResponse,
  type InitShopLogoUploadResponse,
  type MembershipSummaryDto,
  type PublicShopDto,
  type ShopActivityResponse,
  type ShopDetailDto,
  type ShopMemberDto,
  type UserRole,
} from '@printdesk/contracts';
import {
  createConflictError,
  createNotFoundError,
  parseWithSchema,
  type MongoOrderPersistence,
  type OrderStorageAdapter,
  type S3AssetStreamResult,
} from '@printdesk/server-core';
import type {
  AuthRepositories,
  ShopActivityRepositories,
  ShopRepositories,
} from '../repositories/interfaces.js';
import {
  requireOwnedShop,
  requireShopCapability,
  requireShopMembershipRole,
  resolveNewShopSlug,
} from './shopAuthz.js';
import { executeDeleteShop } from './shopDelete.js';
import { buildShopDetailDto, toPublicShopDto } from './shopDtoMappers.js';
import { executeAddShopMember, executeRemoveShopMember } from './shopMembership.js';
import {
  executeCommitShopLogo,
  executeInitShopLogoUpload,
  executeOpenPublicLogo,
  executeRemoveShopLogo,
  executeUpdateShopProfile,
} from './shopProfile.js';
import { resolveShopSubscriptionSummary, type SubscriptionGateRepo } from './subscriptionGate.js';
import type { LegalAgreementService } from './legalAgreement.service.js';
import { runWithOptionalAgreements } from './legalAgreementPolicy.js';

export interface ShopServiceDeps {
  shopRepos: ShopRepositories;
  activityRepos?: ShopActivityRepositories;
  subscriptionRepos?: SubscriptionGateRepo;
  legalAgreementService?: LegalAgreementService;
  orderPersistence?: Pick<MongoOrderPersistence, 'orders' | 'cleanup'>;
  storage?: OrderStorageAdapter | null;
  onAfterDeleteShop?: (shopId: string, now: Date) => Promise<void>;
  authRepos: Pick<
    AuthRepositories,
    'findOrCreateUserByEmail' | 'findUserByEmail' | 'updateSessionActiveShop' | 'recordAudit'
  >;
  now?: () => Date;
}

export interface ShopService {
  createShop(actorUserId: string, rawInput: unknown, sessionId?: string): Promise<ShopDetailDto>;
  listMyShops(actorUserId: string): Promise<MembershipSummaryDto[]>;
  getShopDetail(
    shopId: string,
    actorUserId: string,
    preauthorizedRole?: UserRole,
  ): Promise<ShopDetailDto>;
  updateShop(shopId: string, actorUserId: string, rawInput: unknown): Promise<ShopDetailDto>;
  deleteShop(shopId: string, actorUserId: string, rawInput: unknown): Promise<DeleteShopResponse>;
  updateShopProfile(shopId: string, actorUserId: string, rawInput: unknown): Promise<ShopDetailDto>;
  initShopLogoUpload(
    shopId: string,
    actorUserId: string,
    rawInput: unknown,
  ): Promise<InitShopLogoUploadResponse>;
  commitShopLogo(shopId: string, actorUserId: string, rawInput: unknown): Promise<ShopDetailDto>;
  removeShopLogo(shopId: string, actorUserId: string): Promise<ShopDetailDto>;
  addMember(shopId: string, actorUserId: string, rawInput: unknown): Promise<ShopMemberDto[]>;
  removeMember(shopId: string, actorUserId: string, memberId: string): Promise<ShopMemberDto[]>;
  listActivity(
    shopId: string,
    actorUserId: string,
    rawQuery: unknown,
  ): Promise<ShopActivityResponse>;
  getPublicShopBySlug(rawSlug: string): Promise<PublicShopDto>;
  openPublicShopLogoStream(
    rawSlug: string,
    requestedVersion?: string,
  ): Promise<{ stream: S3AssetStreamResult; mimeType: string; versionMatched: boolean }>;
}

/**
 * Creates shop registration, profile/logo, membership, role authorization, and public lookup services.
 */
export function createShopService(deps: ShopServiceDeps): ShopService {
  const now = deps.now ?? (() => new Date());
  const audit = (
    shopId: string,
    actorUserId: string,
    action: string,
    targetType: string,
    targetId: string,
  ) => deps.authRepos.recordAudit({ shopId, actorUserId, action, targetType, targetId });
  const buildShopDetail = (shopId: string, myRole: UserRole) =>
    buildShopDetailDto(deps, shopId, myRole, now());

  return {
    async createShop(actorUserId, rawInput, sessionId) {
      const input = parseWithSchema(CreateShopSchema, rawInput);
      const memberships = await deps.shopRepos.listMembershipsForUser(actorUserId);
      if (!canRegisterOwnedShop(memberships)) {
        throw createConflictError(
          'Additional shop registration is currently unavailable. Each account can own one shop in V1.',
        );
      }
      const created = await runWithOptionalAgreements(deps.legalAgreementService, {
        userId: actorUserId,
        shopId: null,
        role: 'OWNER',
        acceptedDocuments: input.acceptedAgreements,
        activate: async () => {
          const slug = await resolveNewShopSlug(deps.shopRepos, input.name, input.slug);
          const shop = await deps.shopRepos.createShopWithOwner({
            name: input.name,
            slug,
            ownerUserId: actorUserId,
          });
          return { shopId: shop.id, result: shop };
        },
      });
      if (deps.subscriptionRepos) {
        await deps.subscriptionRepos.ensureTrialForOwner(actorUserId, now());
        await deps.authRepos.recordAudit({
          shopId: created.id,
          actorUserId,
          actorRole: 'SYSTEM',
          action: 'OWNER_TRIAL_STARTED',
          targetType: 'OWNER_SUBSCRIPTION',
          targetId: actorUserId,
        });
      }
      if (sessionId) await deps.authRepos.updateSessionActiveShop(sessionId, created.id);
      await audit(created.id, actorUserId, 'SHOP_CREATED', 'SHOP', created.id);
      return buildShopDetail(created.id, 'OWNER');
    },

    listMyShops: (actorUserId) => deps.shopRepos.listMembershipsForUser(actorUserId),

    async getShopDetail(shopId, actorUserId, preauthorizedRole) {
      const role =
        preauthorizedRole ?? (await requireShopMembershipRole(deps.shopRepos, shopId, actorUserId));
      return buildShopDetail(shopId, role);
    },

    async updateShop(shopId, actorUserId, rawInput) {
      const current = await requireOwnedShop(deps.shopRepos, shopId, actorUserId);
      const patch = parseWithSchema(UpdateShopSchema, rawInput);
      if (current.archivedAt && patch.archived !== false) {
        throw createConflictError('Restore the archived shop before modifying settings');
      }
      const sanitizedPatch: { name?: string; isActive?: boolean; archivedAt?: Date | null } = {};
      if (patch.name !== undefined) sanitizedPatch.name = patch.name;
      if (patch.archived === true) {
        sanitizedPatch.archivedAt = now();
        sanitizedPatch.isActive = false;
      } else if (patch.archived === false) {
        sanitizedPatch.archivedAt = null;
        sanitizedPatch.isActive = patch.isActive ?? true;
      } else if (patch.isActive !== undefined) {
        sanitizedPatch.isActive = patch.isActive;
      }
      const updated = await deps.shopRepos.updateShopById(shopId, sanitizedPatch);
      if (!updated) throw createNotFoundError('Shop not found');
      const action =
        patch.archived === true
          ? 'SHOP_ARCHIVED'
          : patch.archived === false
            ? 'SHOP_RESTORED'
            : 'SHOP_UPDATED';
      await audit(shopId, actorUserId, action, 'SHOP', shopId);
      return buildShopDetail(shopId, 'OWNER');
    },

    async updateShopProfile(shopId, actorUserId, rawInput) {
      await executeUpdateShopProfile(deps.shopRepos, audit, shopId, actorUserId, rawInput);
      return buildShopDetail(shopId, 'OWNER');
    },

    deleteShop: (shopId, actorUserId, rawInput) =>
      executeDeleteShop({
        shopRepos: deps.shopRepos,
        orderPersistence: deps.orderPersistence,
        storage: deps.storage,
        audit,
        onAfterDelete: deps.onAfterDeleteShop,
        shopId,
        actorUserId,
        rawInput,
        now: now(),
      }),

    initShopLogoUpload: (shopId, actorUserId, rawInput) =>
      executeInitShopLogoUpload(deps.shopRepos, deps.storage, shopId, actorUserId, rawInput, now()),

    async commitShopLogo(shopId, actorUserId, rawInput) {
      await executeCommitShopLogo(
        deps.shopRepos,
        deps.storage,
        audit,
        shopId,
        actorUserId,
        rawInput,
        now(),
      );
      return buildShopDetail(shopId, 'OWNER');
    },

    async removeShopLogo(shopId, actorUserId) {
      await executeRemoveShopLogo(deps.shopRepos, deps.storage, audit, shopId, actorUserId);
      return buildShopDetail(shopId, 'OWNER');
    },

    addMember: (shopId, actorUserId, rawInput) =>
      executeAddShopMember(deps.shopRepos, deps.authRepos, audit, shopId, actorUserId, rawInput),

    removeMember: (shopId, actorUserId, memberId) =>
      executeRemoveShopMember(deps.shopRepos, audit, shopId, actorUserId, memberId),

    async listActivity(shopId, actorUserId, rawQuery) {
      await requireShopCapability(deps.shopRepos, shopId, actorUserId, 'canViewShopActivity');
      const query = parseWithSchema(ShopActivityQuerySchema, rawQuery);
      if (!deps.activityRepos) return { items: [], nextCursor: null };
      return deps.activityRepos.listShopActivity(shopId, query);
    },

    async getPublicShopBySlug(rawSlug) {
      const parsed = ShopSlugSchema.safeParse(rawSlug);
      if (!parsed.success) throw createNotFoundError('Shop not found');
      const shop = await deps.shopRepos.findShopBySlug(parsed.data);
      if (!shop) throw createNotFoundError('Shop not found');
      const subscription = await resolveShopSubscriptionSummary(deps, shop, now());
      const acceptingOrders = shop.isActive && (!subscription || subscription.acceptingOrders);
      return toPublicShopDto(shop, acceptingOrders);
    },

    openPublicShopLogoStream: (rawSlug, requestedVersion) =>
      executeOpenPublicLogo(deps.shopRepos, deps.storage, rawSlug, requestedVersion),
  };
}
