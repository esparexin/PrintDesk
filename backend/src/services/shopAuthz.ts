import {
  canRolePerform,
  type InvitationStatus,
  type OperatorCapability,
  type StaffInvitationDto,
  type UserRole,
} from '@printdesk/contracts';
import {
  createConflictError,
  createForbiddenError,
  createNotFoundError,
  createUnauthorizedError,
  generateOpaqueToken,
  hashWithSecret,
} from '@printdesk/server-core';
import type {
  AuthRepositories,
  ShopRecord,
  ShopRepositories,
  StaffInvitationRepositories,
  StaffInvitationRecord,
} from '../repositories/interfaces.js';

/**
 * Verifies active shop membership and optional role requirement for the caller.
 */
export async function requireShopMembershipRole(
  shopRepos: Pick<ShopRepositories, 'findMembership'>,
  shopId: string,
  actorUserId: string,
  requiredRole?: UserRole,
): Promise<UserRole> {
  const membership = await shopRepos.findMembership(shopId, actorUserId);
  if (!membership || !membership.isActive) {
    throw createForbiddenError('Shop membership required');
  }
  if (requiredRole && membership.role !== requiredRole) {
    throw createForbiddenError('Owner permission required');
  }
  return membership.role;
}

/**
 * Verifies active shop membership and centralized operator capability for the caller.
 */
export async function requireShopCapability(
  shopRepos: Pick<ShopRepositories, 'findMembership'>,
  shopId: string,
  actorUserId: string,
  capability: OperatorCapability,
): Promise<UserRole> {
  const role = await requireShopMembershipRole(shopRepos, shopId, actorUserId);
  if (!canRolePerform(role, capability)) {
    throw createForbiddenError('Owner permission required');
  }
  return role;
}

/**
 * Verifies owner membership and loads the authoritative shop record.
 */
export async function requireOwnedShop(
  shopRepos: Pick<ShopRepositories, 'findMembership' | 'findShopById'>,
  shopId: string,
  actorUserId: string,
): Promise<ShopRecord> {
  await requireShopCapability(shopRepos, shopId, actorUserId, 'canManageShopSettings');
  const shop = await shopRepos.findShopById(shopId);
  if (!shop) {
    throw createNotFoundError('Shop not found');
  }
  return shop;
}

/**
 * Generates an initial normalized URL slug candidate for newly registered shops.
 */
export async function resolveNewShopSlug(
  shopRepos: Pick<ShopRepositories, 'findShopBySlug'>,
  name: string,
  requestedSlug?: string,
): Promise<string> {
  if (requestedSlug) return requestedSlug;
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const candidate = base.length >= 2 ? base.slice(0, 56) : 'print-shop';
  const existing = await shopRepos.findShopBySlug(candidate);
  if (!existing) return candidate;
  const suffix =
    generateOpaqueToken(4)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 4) || 'shop';
  return `${candidate}-${suffix}`;
}

/** Hashes an opaque invitation token using HMAC-SHA256 bound to server secret. */
export function hashInviteToken(rawToken: string, secret: string): string {
  return hashWithSecret(`staff-invite:${rawToken}`, secret);
}

/** Maps a stored staff invitation record to its public-safe DTO with live expiry status. */
export function toInvitationDto(rec: StaffInvitationRecord, currentTime: Date): StaffInvitationDto {
  const status: InvitationStatus =
    rec.status === 'PENDING' && rec.expiresAt.getTime() <= currentTime.getTime()
      ? 'EXPIRED'
      : rec.status;
  return {
    id: rec.id,
    shopId: rec.shopId,
    shopName: rec.shopName,
    shopSlug: rec.shopSlug,
    email: rec.email,
    role: rec.role,
    invitedByEmail: rec.invitedByEmail,
    status,
    expiresAt: rec.expiresAt.toISOString(),
    createdAt: rec.createdAt.toISOString(),
  };
}

/** Ensures the acting user exists and is active. */
export async function requireActiveShopUser(
  authRepos: Pick<AuthRepositories, 'findUserById'>,
  userId: string,
) {
  const user = await authRepos.findUserById(userId);
  if (!user || !user.isActive) throw createUnauthorizedError('Authentication required');
  return user;
}

/** Loads and verifies ownership of a pending staff invitation by token or invitation ID. */
export async function loadOwnedPendingInvite(
  authRepos: Pick<AuthRepositories, 'findUserById'>,
  invitationRepos: Pick<StaffInvitationRepositories, 'findByTokenHash' | 'findById'>,
  tokenSecret: string,
  userId: string,
  lookup: { token?: string; invitationId?: string },
) {
  const user = await requireActiveShopUser(authRepos, userId);
  const inv = lookup.token
    ? await invitationRepos.findByTokenHash(hashInviteToken(lookup.token, tokenSecret))
    : await invitationRepos.findById(lookup.invitationId ?? '');
  if (!inv) throw createNotFoundError('Invitation not found');
  if (inv.email !== user.email) {
    throw createForbiddenError('This invitation belongs to a different email address');
  }
  if (inv.status !== 'PENDING') throw createConflictError('Invitation has already been resolved');
  return { user, inv };
}
