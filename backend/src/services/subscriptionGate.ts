import {
  canAddOwnerStaff,
  isOwnerSubscriptionAcceptingOrders,
  resolveEffectiveOwnerSubscriptionStatus,
  type OwnerSubscriptionStatus,
  type ShopSubscriptionSummaryDto,
} from '@printdesk/contracts';
import {
  createConflictError,
  createForbiddenError,
  type OwnerSubscriptionRecord,
  type OwnerSubscriptionRepository,
} from '@printdesk/server-core';
import type { ShopRepositories, StaffInvitationRepositories } from '../repositories/interfaces.js';

export type SubscriptionGateShopRepos = Pick<ShopRepositories, 'listMembershipsForUser'> &
  Partial<Pick<ShopRepositories, 'listMembersByShopId'>>;

export type SubscriptionGateRepo = Pick<
  OwnerSubscriptionRepository,
  'findByOwnerUserId' | 'ensureTrialForOwner'
>;

export interface EffectiveOwnerSubscription {
  ownerUserId: string;
  subscription: OwnerSubscriptionRecord;
  effectiveStatus: OwnerSubscriptionStatus;
}

/**
 * Finds the active (or primary) OWNER user ID for a shop when member listing is available.
 */
export async function resolveShopOwnerUserId(
  shopRepos: Partial<Pick<ShopRepositories, 'listMembersByShopId'>>,
  shopId: string,
): Promise<string | null> {
  if (!shopRepos.listMembersByShopId) {
    return null;
  }
  const members = await shopRepos.listMembersByShopId(shopId);
  const owner = members.find((member) => member.role === 'OWNER');
  return owner?.userId ?? null;
}

/**
 * Loads the shop owner's subscription, backfilling a 30-day trial from shop creation if missing.
 */
export async function ensureEffectiveOwnerSubscription(input: {
  shopRepos: Partial<Pick<ShopRepositories, 'listMembersByShopId'>>;
  subscriptionRepos?: SubscriptionGateRepo;
  shopId: string;
  shopCreatedAt?: Date;
  now: Date;
}): Promise<EffectiveOwnerSubscription | null> {
  if (!input.subscriptionRepos) {
    return null;
  }
  const ownerUserId = await resolveShopOwnerUserId(input.shopRepos, input.shopId);
  if (!ownerUserId) {
    return null;
  }
  let subscription = await input.subscriptionRepos.findByOwnerUserId(ownerUserId);
  if (!subscription) {
    subscription = await input.subscriptionRepos.ensureTrialForOwner(
      ownerUserId,
      input.shopCreatedAt ?? input.now,
    );
  }
  const effectiveStatus = resolveEffectiveOwnerSubscriptionStatus(
    subscription,
    input.now.getTime(),
  );
  return { ownerUserId, subscription, effectiveStatus };
}

export interface SubscriptionGateOrderDeps {
  shopRepos: Partial<Pick<ShopRepositories, 'listMembersByShopId'>>;
  subscriptionRepos?: SubscriptionGateRepo;
}

async function resolveGateStatus(
  deps: SubscriptionGateOrderDeps,
  shop: { id: string; createdAt?: Date },
  now: Date,
): Promise<EffectiveOwnerSubscription | null> {
  return ensureEffectiveOwnerSubscription({
    shopRepos: deps.shopRepos,
    ...(deps.subscriptionRepos ? { subscriptionRepos: deps.subscriptionRepos } : {}),
    shopId: shop.id,
    ...(shop.createdAt ? { shopCreatedAt: shop.createdAt } : {}),
    now,
  });
}

/**
 * Enforces owner subscription active status and configured operator staff quota before invites or acceptance.
 */
export async function assertOwnerCanAddStaff(
  deps: {
    shopRepos: SubscriptionGateShopRepos;
    subscriptionRepos?: SubscriptionGateRepo;
    invitationRepos: Pick<StaffInvitationRepositories, 'countPendingByShop'>;
  },
  shop: { id: string; createdAt?: Date },
  now: Date,
  includePending: boolean,
): Promise<void> {
  const effective = await resolveGateStatus(deps, shop, now);
  if (!effective) {
    return;
  }
  if (effective.effectiveStatus === 'EXPIRED') {
    throw createForbiddenError('Subscription has expired; renew your plan before adding staff');
  }

  const memberships = await deps.shopRepos.listMembershipsForUser(effective.ownerUserId);
  const ownedShopIds = Array.from(
    new Set(
      memberships
        .filter((membership) => membership.role === 'OWNER')
        .map((membership) => membership.shopId),
    ),
  );
  if (!ownedShopIds.includes(shop.id)) {
    ownedShopIds.push(shop.id);
  }

  const operatorUserIds = new Set<string>();
  let pendingInvitations = 0;

  if (deps.shopRepos.listMembersByShopId) {
    for (const ownedShopId of ownedShopIds) {
      const members = await deps.shopRepos.listMembersByShopId(ownedShopId);
      for (const member of members) {
        if (member.role === 'OPERATOR') {
          operatorUserIds.add(member.userId);
        }
      }
      if (includePending) {
        pendingInvitations += await deps.invitationRepos.countPendingByShop(ownedShopId, now);
      }
    }
  }

  const currentOccupied = operatorUserIds.size + pendingInvitations;
  if (!canAddOwnerStaff(currentOccupied, effective.subscription.maxStaffPerOwner)) {
    throw createConflictError(
      `Staff limit reached (${effective.subscription.maxStaffPerOwner} max staff for current subscription)`,
    );
  }
}

export async function resolveShopSubscriptionSummary(
  deps: SubscriptionGateOrderDeps,
  shop: { id: string; createdAt?: Date },
  now: Date,
): Promise<ShopSubscriptionSummaryDto | null> {
  const effective = await resolveGateStatus(deps, shop, now);
  if (!effective) return null;
  const { subscription, effectiveStatus } = effective;
  return {
    planName: subscription.planName,
    status: effectiveStatus,
    billingCycle: subscription.billingCycle,
    maxStaffPerOwner: subscription.maxStaffPerOwner,
    trialEndsAt: subscription.trialEndsAt.toISOString(),
    currentPeriodEnd: subscription.currentPeriodEnd
      ? subscription.currentPeriodEnd.toISOString()
      : null,
    acceptingOrders: effectiveStatus !== 'EXPIRED',
  };
}

/**
 * Blocks new customer upload sessions and order commits when the shop owner's subscription is expired.
 */
export async function assertShopAcceptingNewOrders(
  deps: SubscriptionGateOrderDeps,
  shop: { id: string; createdAt?: Date },
  now: Date,
): Promise<void> {
  const effective = await resolveGateStatus(deps, shop, now);
  if (!effective) {
    return;
  }
  if (!isOwnerSubscriptionAcceptingOrders(effective.subscription, now.getTime())) {
    throw createForbiddenError('This shop is not accepting new orders right now');
  }
}
