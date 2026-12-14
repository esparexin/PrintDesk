import { buildShopActivityPage } from '../repositories/activityFormat.js';
import type {
  ShopActivityRepositories,
  ShopRepositories,
  StaffInvitationRecord,
  StaffInvitationRepositories,
} from '../repositories/interfaces.js';
import type { InMemoryAuthStore } from './inMemoryAuthRepo.js';
import type { InMemoryOrderStore } from './inMemoryOrderRepo.js';

export function createInMemoryInvitationRepo(
  store: InMemoryAuthStore,
  shopRepos: ShopRepositories,
  getNowMs: () => number = () => Date.now(),
): StaffInvitationRepositories & {
  revokeAllForShop: (shopId: string, now: Date) => Promise<void>;
} {
  const invitations = new Map<string, StaffInvitationRecord>();

  async function hydrate(rec: StaffInvitationRecord): Promise<StaffInvitationRecord> {
    const shop = await shopRepos.findShopById(rec.shopId);
    const inviter = store.users.get(rec.invitedByUserId);
    return {
      ...rec,
      shopName: shop?.name ?? rec.shopName,
      shopSlug: shop?.slug ?? rec.shopSlug,
      invitedByEmail: inviter?.email ?? rec.invitedByEmail,
    };
  }

  function querySorted(predicate: (inv: StaffInvitationRecord) => boolean) {
    const list = [...invitations.values()]
      .filter(predicate)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return Promise.all(list.map(hydrate));
  }

  return {
    async create(input) {
      const created: StaffInvitationRecord = {
        id: store.nextId('inv'),
        shopId: input.shopId,
        shopName: 'Shop',
        shopSlug: 'shop',
        email: input.email.trim().toLowerCase(),
        role: input.role,
        tokenHash: input.tokenHash,
        invitedByUserId: input.invitedByUserId,
        invitedByEmail: null,
        status: 'PENDING',
        expiresAt: input.expiresAt,
        acceptedAt: null,
        acceptedByUserId: null,
        revokedAt: null,
        createdAt: new Date(getNowMs()),
      };
      invitations.set(created.id, created);
      return hydrate(created);
    },

    async countPendingByShop(shopId, now) {
      let count = 0;
      for (const inv of invitations.values()) {
        if (inv.shopId === shopId && inv.status === 'PENDING' && inv.expiresAt > now) count += 1;
      }
      return count;
    },

    async findPendingByShopAndEmail(shopId, email, now) {
      const norm = email.trim().toLowerCase();
      for (const inv of invitations.values()) {
        if (
          inv.shopId === shopId &&
          inv.email === norm &&
          inv.status === 'PENDING' &&
          inv.expiresAt > now
        ) {
          return hydrate(inv);
        }
      }
      return null;
    },

    async findById(invitationId) {
      const inv = invitations.get(invitationId);
      return inv ? hydrate(inv) : null;
    },

    async findByTokenHash(tokenHash) {
      for (const inv of invitations.values()) {
        if (inv.tokenHash === tokenHash) return hydrate(inv);
      }
      return null;
    },

    async listByShop(shopId) {
      return querySorted((inv) => inv.shopId === shopId);
    },

    async listPendingByEmail(email, now) {
      const norm = email.trim().toLowerCase();
      return querySorted(
        (inv) => inv.email === norm && inv.status === 'PENDING' && inv.expiresAt > now,
      );
    },

    async consumeAtomically(invitationId, userId, now) {
      const inv = invitations.get(invitationId);
      if (!inv || inv.status !== 'PENDING' || inv.expiresAt <= now) return false;
      inv.status = 'ACCEPTED';
      inv.acceptedAt = now;
      inv.acceptedByUserId = userId;
      return true;
    },

    async revokeById(invitationId, now) {
      const inv = invitations.get(invitationId);
      if (!inv || inv.status !== 'PENDING') return false;
      inv.status = 'REVOKED';
      inv.revokedAt = now;
      return true;
    },

    async deletePendingById(invitationId) {
      const inv = invitations.get(invitationId);
      if (inv && inv.status === 'PENDING') invitations.delete(invitationId);
    },

    async revokeAllForShop(shopId, now) {
      for (const inv of invitations.values()) {
        if (inv.shopId === shopId && inv.status === 'PENDING') {
          inv.status = 'REVOKED';
          inv.revokedAt = now;
        }
      }
    },
  };
}

export function createInMemoryActivityRepo(
  authStore: InMemoryAuthStore,
  orderStore?: InMemoryOrderStore,
): ShopActivityRepositories {
  return {
    async listShopActivity(shopId, query) {
      const audits = authStore.audits
        .filter((a) => a.shopId === shopId)
        .map((a) => ({
          id: a.id,
          action: a.action,
          actorEmail: a.actorUserId ? (authStore.users.get(a.actorUserId)?.email ?? null) : null,
          targetType: a.targetType,
          targetId: a.targetId,
          orderNumber: a.orderId ? (orderStore?.orders.get(a.orderId)?.orderNumber ?? null) : null,
          createdAt: a.createdAt,
        }));

      const orderEvents = (orderStore?.orderEvents ?? [])
        .filter((e) => e.shopId === shopId)
        .map((e) => ({
          id: e.id,
          orderId: e.orderId,
          orderNumber: orderStore?.orders.get(e.orderId)?.orderNumber ?? null,
          actorType: e.actorType,
          actorEmail: e.actorUserId ? (authStore.users.get(e.actorUserId)?.email ?? null) : null,
          fromStatus: e.fromStatus,
          toStatus: e.toStatus,
          createdAt: e.createdAt,
        }));

      return buildShopActivityPage({ audits, orderEvents, query });
    },
  };
}
