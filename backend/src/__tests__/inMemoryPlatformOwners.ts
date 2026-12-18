import type { AdminOwnersQuery } from '@printdesk/contracts';
import { filterAndPaginate } from '../repositories/admin.repo.js';
import {
  buildAdminOwnerAggregate,
  type AdminOwnerAggregate,
} from '../repositories/platformRbac.types.js';
import type { InMemoryAuthStore } from './inMemoryAuthRepo.js';
import type { InMemoryShopState } from './inMemoryShopRepo.js';

export function buildInMemoryOwnerAggregates(
  store: InMemoryAuthStore,
  getShopState: () => InMemoryShopState,
  now: () => Date,
): AdminOwnerAggregate[] {
  const { shops, memberships } = getShopState();
  const byOwner = new Map<string, AdminOwnerAggregate['shops']>();
  for (const m of memberships.values()) {
    if (!m.isActive || m.role !== 'OWNER') continue;
    const shop = shops.get(m.shopId);
    if (!shop || shop.deletedAt) continue;
    const staffCount = [...memberships.values()].filter(
      (op) => op.shopId === shop.id && op.isActive && op.role === 'OPERATOR',
    ).length;
    const list = byOwner.get(m.userId) ?? [];
    list.push({
      shopId: shop.id,
      shopName: shop.name,
      shopSlug: shop.slug,
      isActive: shop.isActive,
      archivedAt: shop.archivedAt,
      staffCount,
    });
    byOwner.set(m.userId, list);
  }
  const out: AdminOwnerAggregate[] = [];
  for (const [ownerId, ownerShops] of byOwner.entries()) {
    const user = store.users.get(ownerId);
    if (!user) continue;
    const t = now();
    out.push(
      buildAdminOwnerAggregate(ownerId, { ...user, createdAt: t, updatedAt: t }, ownerShops),
    );
  }
  return out;
}

export function createInMemoryOwnerMethods(
  store: InMemoryAuthStore,
  getShopState: () => InMemoryShopState,
  now: () => Date,
) {
  const buildAll = () => buildInMemoryOwnerAggregates(store, getShopState, now);
  return {
    async listShopOwners(query: AdminOwnersQuery) {
      let rows = buildAll();
      if (query.status === 'ACTIVE') rows = rows.filter((r) => r.isActive);
      else if (query.status === 'SUSPENDED') rows = rows.filter((r) => !r.isActive);
      return filterAndPaginate(rows, query, (r) => [
        r.email,
        r.name,
        ...r.shops.flatMap((s) => [s.shopName, s.shopSlug]),
      ]);
    },
    findShopOwnerById: async (ownerUserId: string) =>
      buildAll().find((r) => r.ownerUserId === ownerUserId) ?? null,
    async updateShopOwnerStatus(input: { ownerUserId: string; isActive: boolean; now: Date }) {
      const user = store.users.get(input.ownerUserId);
      if (!user) return null;
      user.isActive = input.isActive;
      if (!input.isActive) {
        await store.authRepos.revokeAllSessionsForUser(user.id, input.now);
      }
      return buildAll().find((r) => r.ownerUserId === input.ownerUserId) ?? null;
    },
  };
}
