import { ADMIN_ROLES, type AdminRole, type AdminUserMembershipDto } from '@printdesk/contracts';
import {
  filterAndPaginate,
  type AdminAuditRecord,
  type AdminRepository,
  type AdminShopAggregate,
  type AdminUserAggregate,
} from '../repositories/admin.repo.js';
import type { InMemoryAuthStore } from './inMemoryAuthRepo.js';
import type { InMemoryShopState } from './inMemoryShopRepo.js';

export function createInMemoryAdminRepo(
  store: InMemoryAuthStore,
  getShopState: () => InMemoryShopState,
): AdminRepository {
  const buildShopRows = (): AdminShopAggregate[] => {
    const { shops, memberships } = getShopState();
    const rows: AdminShopAggregate[] = [];
    for (const shop of shops.values()) {
      if (shop.deletedAt) continue;
      let ownerUserId: string | null = null;
      let staffCount = 0;
      for (const m of memberships.values()) {
        if (m.shopId !== shop.id) continue;
        if (m.role === 'OWNER' && (m.isActive || !ownerUserId)) ownerUserId = m.userId;
        if (m.role === 'OPERATOR' && m.isActive) staffCount += 1;
      }
      const owner = ownerUserId ? store.users.get(ownerUserId) : undefined;
      if (!ownerUserId || !owner) continue;
      rows.push({
        shopId: shop.id,
        shopName: shop.name,
        shopSlug: shop.slug,
        isActive: shop.isActive,
        archivedAt: shop.archivedAt,
        ownerUserId,
        ownerEmail: owner.email,
        ownerName: owner.name,
        ownerActive: owner.isActive,
        staffCount,
        createdAt: shop.createdAt,
      });
    }
    return rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  };

  const buildUserRows = (): AdminUserAggregate[] => {
    const { shops, memberships } = getShopState();
    const byUser = new Map<string, AdminUserMembershipDto[]>();
    for (const m of memberships.values()) {
      const shop = shops.get(m.shopId);
      if (!shop || shop.deletedAt) continue;
      const list = byUser.get(m.userId) ?? [];
      list.push({
        shopId: shop.id,
        shopName: shop.name,
        shopSlug: shop.slug,
        role: m.role,
        isActive: m.isActive,
      });
      byUser.set(m.userId, list);
    }
    return [...store.users.values()]
      .map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        isActive: u.isActive,
        ...(u.adminRole ? { adminRole: u.adminRole } : {}),
        memberships: byUser.get(u.id) ?? [],
        createdAt: new Date(0),
        updatedAt: new Date(0),
      }))
      .sort((a, b) => b.id.localeCompare(a.id));
  };

  return {
    async getPlatformCounts() {
      const { shops, memberships } = getShopState();
      const firstByOwner = new Map<string, Date>();
      let totalStaff = 0;
      for (const m of memberships.values()) {
        if (!m.isActive) continue;
        if (m.role === 'OPERATOR') totalStaff += 1;
        if (m.role === 'OWNER') {
          const shop = shops.get(m.shopId);
          const prev = firstByOwner.get(m.userId);
          if (shop && !shop.deletedAt && (!prev || shop.createdAt < prev)) {
            firstByOwner.set(m.userId, shop.createdAt);
          }
        }
      }
      const liveShops = [...shops.values()].filter((s) => !s.deletedAt);
      const activeShops = liveShops.filter((s) => s.isActive && !s.archivedAt).length;
      const owners = [...firstByOwner.entries()].map(([ownerUserId, firstShopCreatedAt]) => ({
        ownerUserId,
        firstShopCreatedAt,
      }));
      return { totalShops: liveShops.length, activeShops, totalStaff, owners };
    },

    listShops: async (query) =>
      filterAndPaginate(buildShopRows(), query, (r) => [
        r.shopName,
        r.shopSlug,
        r.ownerEmail,
        r.ownerName,
      ]),

    findShopWithOwner: async (shopId) => buildShopRows().find((r) => r.shopId === shopId) ?? null,

    async updateShopAndOwnerStatus(input) {
      const current = buildShopRows().find((r) => r.shopId === input.shopId);
      if (!current) return null;
      const { shops } = getShopState();
      const shop = shops.get(input.shopId);
      if (shop && input.isActive !== undefined) shop.isActive = input.isActive;
      const owner = store.users.get(current.ownerUserId);
      if (owner && input.ownerActive !== undefined) {
        owner.isActive = input.ownerActive;
        if (!input.ownerActive) {
          for (const s of store.sessions.values()) {
            if (s.userId === owner.id && !s.revokedAt) s.revokedAt = input.now;
          }
        }
      }
      return buildShopRows().find((r) => r.shopId === input.shopId) ?? null;
    },

    async listUsers(query) {
      const envSet = new Set((query.envSuperAdminEmails ?? []).map((e) => e.trim().toLowerCase()));
      let rows = buildUserRows();
      if (query.status === 'ACTIVE') rows = rows.filter((u) => u.isActive);
      else if (query.status === 'SUSPENDED') rows = rows.filter((u) => !u.isActive);
      if (query.role === 'ADMIN_ONLY') {
        rows = rows.filter((u) => Boolean(u.adminRole) || envSet.has(u.email.toLowerCase()));
      } else if (query.role === 'OWNER' || query.role === 'OPERATOR') {
        rows = rows.filter((u) => u.memberships.some((m) => m.isActive && m.role === query.role));
      } else if (query.role === 'NO_SHOP') {
        rows = rows.filter(
          (u) =>
            !u.adminRole &&
            !envSet.has(u.email.toLowerCase()) &&
            !u.memberships.some((m) => m.isActive),
        );
      }
      return filterAndPaginate(rows, query, (u) => [
        u.email,
        u.name,
        ...u.memberships.flatMap((m) => [m.shopName, m.shopSlug]),
      ]);
    },

    findUserForAdmin: async (userId) => buildUserRows().find((u) => u.id === userId) ?? null,

    async countActiveSuperAdmins(envSuperAdminEmails, excludeUserId) {
      const envSet = new Set(envSuperAdminEmails.map((e) => e.trim().toLowerCase()));
      return buildUserRows().filter(
        (u) =>
          u.isActive &&
          u.id !== excludeUserId &&
          (u.adminRole === 'SUPER_ADMIN' || envSet.has(u.email.toLowerCase())),
      ).length;
    },

    async updateUserStatus(input) {
      const user = store.users.get(input.userId);
      if (!user) return null;
      user.isActive = input.isActive;
      if (!input.isActive) {
        for (const s of store.sessions.values()) {
          if (s.userId === user.id && !s.revokedAt) s.revokedAt = input.now;
        }
      }
      return buildUserRows().find((u) => u.id === input.userId) ?? null;
    },

    async updateUserAdminRole(input: { userId: string; adminRole: AdminRole | null }) {
      const user = store.users.get(input.userId);
      if (!user) return null;
      if (input.adminRole === null) delete user.adminRole;
      else user.adminRole = input.adminRole;
      return buildUserRows().find((u) => u.id === input.userId) ?? null;
    },

    async listActivity(query) {
      const adminRoleSet = new Set<string>(ADMIN_ROLES);
      const audits: AdminAuditRecord[] = store.audits
        .filter(
          (a) =>
            a.actorScope === 'PLATFORM' ||
            (a.actorRole ? adminRoleSet.has(a.actorRole) : false) ||
            a.targetType === 'SUBSCRIPTION_PLAN' ||
            a.targetType === 'OWNER_SUBSCRIPTION' ||
            a.targetType === 'BILLING_PAYMENT' ||
            a.targetType === 'SITE_LEGAL_SETTINGS' ||
            a.targetType === 'USER' ||
            a.action === 'ADMIN_SHOP_STATUS_UPDATED' ||
            a.action === 'ADMIN_USER_STATUS_UPDATED' ||
            a.action === 'ADMIN_USER_ROLE_UPDATED' ||
            a.action === 'OWNER_TRIAL_STARTED',
        )
        .map((a) => ({
          id: a.id,
          action: a.action,
          targetType: a.targetType,
          targetId: a.targetId,
          actorEmail: a.actorUserId ? (store.users.get(a.actorUserId)?.email ?? null) : null,
          createdAt: a.createdAt,
        }))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return filterAndPaginate(audits, query, (i) => [
        i.action,
        i.targetType,
        i.targetId,
        i.actorEmail,
      ]);
    },
  };
}
