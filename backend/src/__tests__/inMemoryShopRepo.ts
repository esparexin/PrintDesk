import {
  V1_SHOP_POLICY,
  type MembershipSummaryDto,
  type ShopMemberDto,
  type UserRole,
} from '@printdesk/contracts';
import { createConflictError } from '@printdesk/server-core';
import type { MembershipRecord, ShopRecord, ShopRepositories } from '../repositories/interfaces.js';
import type { InMemoryAuthStore } from './inMemoryAuthRepo.js';

export interface InMemoryShopState {
  shops: Map<string, ShopRecord>;
  memberships: Map<string, MembershipRecord & { createdAt: Date }>;
}

export function createInMemoryShopRepo(
  store: InMemoryAuthStore,
  getNow?: () => Date,
): ShopRepositories & { getInternalState: () => InMemoryShopState } {
  const shops = new Map<string, ShopRecord>();
  const memberships = new Map<string, MembershipRecord & { createdAt: Date }>();
  const inFlightOwners = new Set<string>();

  return {
    async createShopWithOwner(input) {
      if (inFlightOwners.has(input.ownerUserId)) {
        throw createConflictError('Shop registration is already in progress. Please try again.');
      }
      inFlightOwners.add(input.ownerUserId);
      try {
        let ownedCount = 0;
        for (const m of memberships.values()) {
          if (m.userId === input.ownerUserId && m.role === 'OWNER' && m.isActive) {
            ownedCount += 1;
          }
        }
        if (ownedCount >= V1_SHOP_POLICY.maxOwnedShopsPerUser) {
          throw createConflictError(
            'Additional shop registration is currently unavailable. Each account can own one shop in V1.',
          );
        }
        for (const existing of shops.values()) {
          if (existing.slug === input.slug) {
            throw createConflictError('A shop with this slug already exists');
          }
        }
        const createdNow = getNow ? getNow() : new Date();
        const shop: ShopRecord = {
          id: store.nextId('shop'),
          name: input.name,
          slug: input.slug,
          isActive: true,
          archivedAt: null,
          createdAt: createdNow,
        };
        shops.set(shop.id, shop);
        const memberId = store.nextId('mem');
        memberships.set(memberId, {
          id: memberId,
          shopId: shop.id,
          userId: input.ownerUserId,
          role: 'OWNER',
          isActive: true,
          createdAt: new Date(),
        });
        return shop;
      } finally {
        inFlightOwners.delete(input.ownerUserId);
      }
    },

    findShopById: async (shopId) => {
      const shop = shops.get(shopId);
      return shop && !shop.deletedAt ? { ...shop } : null;
    },

    async findShopBySlug(slug) {
      for (const shop of shops.values()) {
        if (shop.slug === slug && !shop.deletedAt) return shop;
      }
      return null;
    },

    async updateShopById(shopId, patch) {
      const shop = shops.get(shopId);
      if (!shop || shop.deletedAt) return null;
      if (patch.name !== undefined) shop.name = patch.name;
      if (patch.isActive !== undefined) shop.isActive = patch.isActive;
      if (patch.archivedAt !== undefined) shop.archivedAt = patch.archivedAt;
      return { ...shop };
    },

    async updateShopProfileById(shopId, patch) {
      const shop = shops.get(shopId);
      if (!shop) return null;
      const nextProfile: Record<string, unknown> = { ...(shop.profile ?? {}) };
      const nextAddress: Record<string, unknown> = { ...(shop.profile?.address ?? {}) };
      for (const [k, v] of Object.entries(patch.setFields)) {
        if (k === 'name' && typeof v === 'string') shop.name = v;
        else if (k.startsWith('address.')) nextAddress[k.slice('address.'.length)] = v;
        else nextProfile[k] = v;
      }
      for (const u of patch.unsetFields) {
        if (u === 'address') {
          delete nextProfile['address'];
          for (const ak of Object.keys(nextAddress)) delete nextAddress[ak];
        } else if (u.startsWith('address.')) {
          delete nextAddress[u.slice('address.'.length)];
        } else {
          delete nextProfile[u];
        }
      }
      if (Object.keys(nextAddress).length > 0) nextProfile['address'] = nextAddress;
      else delete nextProfile['address'];
      if (Object.keys(nextProfile).length > 0) shop.profile = nextProfile;
      else delete shop.profile;
      return { ...shop };
    },

    async updateShopLogoById(shopId, logo) {
      const shop = shops.get(shopId);
      if (!shop || shop.deletedAt) return null;
      if (logo) shop.logo = logo;
      else delete shop.logo;
      return { ...shop };
    },

    async softDeleteShopAtomic(shopId, now) {
      const shop = shops.get(shopId);
      if (!shop || shop.deletedAt) return false;
      shop.deletedAt = now;
      shop.isActive = false;
      delete shop.logo;
      for (const m of memberships.values()) {
        if (m.shopId === shopId) m.isActive = false;
      }
      for (const sess of store.sessions.values()) {
        if (sess.activeShopId === shopId) sess.activeShopId = null;
      }
      return true;
    },

    async listMembershipsForUser(userId) {
      const user = store.users.get(userId);
      if (!user || !user.isActive) return [];
      const result: MembershipSummaryDto[] = [];
      for (const m of memberships.values()) {
        if (m.userId === userId && m.isActive) {
          const shop = shops.get(m.shopId);
          if (shop && !shop.deletedAt) {
            result.push({
              shopId: shop.id,
              shopName: shop.name,
              shopSlug: shop.slug,
              shopActive: shop.isActive,
              role: m.role,
            });
          }
        }
      }
      return result;
    },

    async findMembership(shopId, userId) {
      const user = store.users.get(userId);
      if (!user || !user.isActive) return null;
      for (const m of memberships.values()) {
        if (m.shopId === shopId && m.userId === userId && m.isActive) return m;
      }
      return null;
    },

    async findActiveOwnerUserIdByShopId(shopId) {
      for (const m of memberships.values()) {
        if (m.shopId === shopId && m.isActive && m.role === 'OWNER') return m.userId;
      }
      return null;
    },

    async listMembersByShopId(shopId) {
      const list: ShopMemberDto[] = [];
      for (const m of memberships.values()) {
        if (m.shopId === shopId && m.isActive) {
          const user = store.users.get(m.userId);
          if (user && user.isActive) {
            list.push({
              memberId: m.id,
              userId: user.id,
              email: user.email,
              name: user.name,
              role: m.role,
              joinedAt: m.createdAt.toISOString(),
            });
          }
        }
      }
      return list;
    },

    async findMembershipById(shopId, memberId) {
      const m = memberships.get(memberId);
      return m && m.shopId === shopId ? m : null;
    },

    async upsertMembership(input: { shopId: string; userId: string; role: UserRole }) {
      for (const m of memberships.values()) {
        if (m.shopId === input.shopId && m.userId === input.userId) {
          m.role = input.role;
          m.isActive = true;
          return m;
        }
      }
      const created = {
        id: store.nextId('mem'),
        shopId: input.shopId,
        userId: input.userId,
        role: input.role,
        isActive: true,
        createdAt: new Date(),
      };
      memberships.set(created.id, created);
      return created;
    },

    async countActiveOwners(shopId) {
      let count = 0;
      for (const m of memberships.values()) {
        if (m.shopId === shopId && m.isActive && m.role === 'OWNER') count += 1;
      }
      return count;
    },

    async removeMembershipById(shopId, memberId) {
      const m = memberships.get(memberId);
      if (!m || m.shopId !== shopId || !m.isActive) return false;
      m.isActive = false;
      return true;
    },

    async clearActiveShopOnSessions(userId, shopId) {
      for (const s of store.sessions.values()) {
        if (s.userId === userId && s.activeShopId === shopId) s.activeShopId = null;
      }
    },
    getInternalState: () => ({ shops, memberships }),
  };
}
