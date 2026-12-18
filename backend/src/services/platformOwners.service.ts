import {
  AdminOwnersQuerySchema,
  AdminUpdateOwnerStatusSchema,
  createPaginationMeta,
  resolveEffectiveOwnerSubscriptionStatus,
  type AdminOwnerListResponse,
  type AdminOwnerRowDto,
  type PlatformAccessDto,
} from '@printdesk/contracts';
import {
  createForbiddenError,
  createNotFoundError,
  parseWithSchema,
  type OwnerSubscriptionRepository,
} from '@printdesk/server-core';
import type {
  AdminOwnerAggregate,
  AuthRepositories,
  PlatformRbacRepository,
} from '../repositories/index.js';
import { ensureOwnerSubsByIds, recordPlatformAudit } from './adminMappers.js';

export interface PlatformOwnersServiceDeps {
  platformRbacRepos: PlatformRbacRepository;
  subscriptionRepos: OwnerSubscriptionRepository;
  authRepos: Pick<AuthRepositories, 'recordAudit'>;
  isSuperAdminEmail?: (email: string) => boolean;
  now?: () => Date;
}

function toOwnerRowDto(
  agg: AdminOwnerAggregate,
  sub: { status: AdminOwnerRowDto['subscriptionStatus']; planName: string | null },
): AdminOwnerRowDto {
  return {
    ownerUserId: agg.ownerUserId,
    email: agg.email,
    name: agg.name,
    isActive: agg.isActive,
    shops: agg.shops.map((s) => ({
      shopId: s.shopId,
      shopName: s.shopName,
      shopSlug: s.shopSlug,
      isActive: s.isActive,
      archivedAt: s.archivedAt ? s.archivedAt.toISOString() : null,
      staffCount: s.staffCount,
    })),
    subscriptionStatus: sub.status,
    planName: sub.planName,
    createdAt: agg.createdAt.toISOString(),
    updatedAt: agg.updatedAt.toISOString(),
  };
}

export interface PlatformOwnersService {
  listOwners(rawQuery: unknown): Promise<AdminOwnerListResponse>;
  updateOwnerStatus(
    ownerUserId: string,
    actorUserId: string,
    actorAccess: PlatformAccessDto | undefined,
    rawInput: unknown,
  ): Promise<AdminOwnerRowDto>;
}

/** Manages external Shop Owner customer accounts separately from internal Platform RBAC staff. */
export function createPlatformOwnersService(
  deps: PlatformOwnersServiceDeps,
): PlatformOwnersService {
  const now = deps.now ?? (() => new Date());

  async function hydrateSubscriptionMap(owners: AdminOwnerAggregate[], nowMs: number) {
    const subs = await ensureOwnerSubsByIds(
      deps.subscriptionRepos,
      owners.map((o) => ({ ownerUserId: o.ownerUserId, firstShopCreatedAt: o.createdAt })),
    );
    const out = new Map<
      string,
      { status: AdminOwnerRowDto['subscriptionStatus']; planName: string | null }
    >();
    for (const o of owners) {
      const sub = subs.get(o.ownerUserId);
      out.set(
        o.ownerUserId,
        sub
          ? { status: resolveEffectiveOwnerSubscriptionStatus(sub, nowMs), planName: sub.planName }
          : { status: null, planName: null },
      );
    }
    return out;
  }

  return {
    async listOwners(rawQuery) {
      const query = parseWithSchema(AdminOwnersQuerySchema, rawQuery);
      const { items, total } = await deps.platformRbacRepos.listShopOwners(query);
      const subMap = await hydrateSubscriptionMap(items, now().getTime());
      return {
        items: items.map((item) =>
          toOwnerRowDto(item, subMap.get(item.ownerUserId) ?? { status: null, planName: null }),
        ),
        pagination: createPaginationMeta(query.page, query.limit, total),
      };
    },

    async updateOwnerStatus(ownerUserId, actorUserId, actorAccess, rawInput) {
      const input = parseWithSchema(AdminUpdateOwnerStatusSchema, rawInput);
      const existing = await deps.platformRbacRepos.findShopOwnerById(ownerUserId);
      if (!existing) throw createNotFoundError('Shop owner not found');
      if (await deps.platformRbacRepos.hasAnyPlatformAccess(ownerUserId, deps.isSuperAdminEmail)) {
        throw createForbiddenError('Platform RBAC accounts cannot be modified here');
      }
      const currentTime = now();
      const updated = await deps.platformRbacRepos.updateShopOwnerStatus({
        ownerUserId,
        isActive: input.isActive,
        now: currentTime,
      });
      if (!updated) throw createNotFoundError('Shop owner not found');
      const subMap = await hydrateSubscriptionMap([updated], currentTime.getTime());
      await recordPlatformAudit(
        deps.authRepos,
        actorUserId,
        'ADMIN_OWNER_STATUS_UPDATED',
        'USER',
        updated.ownerUserId,
        null,
        actorAccess?.roleKey ?? 'SUPER_ADMIN',
      );
      return toOwnerRowDto(
        updated,
        subMap.get(updated.ownerUserId) ?? { status: null, planName: null },
      );
    },
  };
}
