import {
  resolveEffectiveOwnerSubscriptionStatus,
  type AdminShopRowDto,
  type AdminUserRowDto,
  type OwnerSubscriptionDto,
  type SubscriptionPlanDto,
} from '@printdesk/contracts';
import type {
  OwnerSubscriptionRecord,
  OwnerSubscriptionRepository,
  SubscriptionPlanRecord,
} from '@printdesk/server-core';
import type { AdminShopAggregate, AdminUserAggregate } from '../repositories/admin.repo.js';
import type { AuthRepositories } from '../repositories/interfaces.js';

export const DAY_MS = 86_400_000;

export function toPlanDto(plan: SubscriptionPlanRecord): SubscriptionPlanDto {
  return {
    id: plan.id,
    code: plan.code,
    name: plan.name,
    description: plan.description,
    status: plan.status,
    currency: plan.currency,
    monthlyPriceMinor: plan.monthlyPriceMinor,
    yearlyPriceMinor: plan.yearlyPriceMinor,
    maxShopsPerOwner: plan.maxShopsPerOwner,
    maxStaffPerOwner: plan.maxStaffPerOwner,
    publishedAt: plan.publishedAt ? plan.publishedAt.toISOString() : null,
    archivedAt: plan.archivedAt ? plan.archivedAt.toISOString() : null,
    createdAt: plan.createdAt.toISOString(),
    updatedAt: plan.updatedAt.toISOString(),
  };
}

export function toOwnerSubscriptionDto(
  sub: OwnerSubscriptionRecord,
  nowMs: number,
): OwnerSubscriptionDto {
  return {
    id: sub.id,
    ownerUserId: sub.ownerUserId,
    planId: sub.planId,
    planCode: sub.planCode,
    planName: sub.planName,
    status: resolveEffectiveOwnerSubscriptionStatus(sub, nowMs),
    billingCycle: sub.billingCycle,
    currency: sub.currency,
    lockedPriceMinor: sub.lockedPriceMinor,
    maxShopsPerOwner: sub.maxShopsPerOwner,
    maxStaffPerOwner: sub.maxStaffPerOwner,
    trialStartedAt: sub.trialStartedAt.toISOString(),
    trialEndsAt: sub.trialEndsAt.toISOString(),
    currentPeriodStart: sub.currentPeriodStart ? sub.currentPeriodStart.toISOString() : null,
    currentPeriodEnd: sub.currentPeriodEnd ? sub.currentPeriodEnd.toISOString() : null,
    updatedAt: sub.updatedAt.toISOString(),
  };
}

export function toAdminShopRow(
  row: AdminShopAggregate,
  sub: OwnerSubscriptionRecord,
  nowMs: number,
): AdminShopRowDto {
  return {
    shopId: row.shopId,
    shopName: row.shopName,
    shopSlug: row.shopSlug,
    isActive: row.isActive,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    ownerUserId: row.ownerUserId,
    ownerEmail: row.ownerEmail,
    ownerName: row.ownerName,
    ownerActive: row.ownerActive,
    staffCount: row.staffCount,
    subscriptionStatus: resolveEffectiveOwnerSubscriptionStatus(sub, nowMs),
    trialEndsAt: sub.trialEndsAt.toISOString(),
    currentPeriodEnd: sub.currentPeriodEnd ? sub.currentPeriodEnd.toISOString() : null,
    maxStaffPerOwner: sub.maxStaffPerOwner,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toAdminUserRow(
  user: AdminUserAggregate,
  isEnvSuperAdmin: boolean,
): AdminUserRowDto {
  const effectiveAdminRole = isEnvSuperAdmin ? 'SUPER_ADMIN' : user.adminRole;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    isActive: user.isActive,
    ...(effectiveAdminRole ? { adminRole: effectiveAdminRole } : {}),
    isEnvSuperAdmin,
    memberships: user.memberships,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export async function ensureOwnerSubsByIds(
  subscriptionRepos: Pick<
    OwnerSubscriptionRepository,
    'listByOwnerUserIds' | 'ensureTrialForOwner'
  >,
  owners: Array<{ ownerUserId: string; firstShopCreatedAt: Date }>,
): Promise<Map<string, OwnerSubscriptionRecord>> {
  const ownerIds = owners.map((o) => o.ownerUserId);
  const existing = ownerIds.length > 0 ? await subscriptionRepos.listByOwnerUserIds(ownerIds) : [];
  const byOwner = new Map(existing.map((sub) => [sub.ownerUserId, sub]));
  for (const owner of owners) {
    if (!byOwner.has(owner.ownerUserId)) {
      const created = await subscriptionRepos.ensureTrialForOwner(
        owner.ownerUserId,
        owner.firstShopCreatedAt,
      );
      byOwner.set(owner.ownerUserId, created);
    }
  }
  return byOwner;
}

export function recordPlatformAudit(
  authRepos: Pick<AuthRepositories, 'recordAudit'>,
  actorUserId: string,
  action: string,
  targetType: string,
  targetId: string,
  shopId?: string | null,
  actorRole = 'SUPER_ADMIN',
): Promise<void> {
  return authRepos.recordAudit({
    actorUserId,
    actorRole,
    actorScope: 'PLATFORM',
    action,
    targetType,
    targetId,
    ...(shopId !== undefined ? { shopId } : {}),
  });
}

export function toAdminActivityItem(item: {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  actorEmail: string | null;
  createdAt: Date;
}) {
  return {
    id: item.id,
    action: item.action,
    targetType: item.targetType,
    targetId: item.targetId,
    actorEmail: item.actorEmail,
    summary: item.targetId ? `${item.action} (${item.targetType}:${item.targetId})` : item.action,
    createdAt: item.createdAt.toISOString(),
  };
}

export function applyOwnerSubscriptionDates(input: {
  extendDays?: number | undefined;
  planId?: string | undefined;
  requestedStatus?: 'TRIAL' | 'ACTIVE' | 'EXPIRED' | undefined;
  current: OwnerSubscriptionRecord;
  patch: {
    status?: 'TRIAL' | 'ACTIVE' | 'EXPIRED' | undefined;
    billingCycle?: 'TRIAL' | 'MONTHLY' | 'YEARLY' | undefined;
    trialEndsAt?: Date | undefined;
    currentPeriodStart?: Date | null | undefined;
    currentPeriodEnd?: Date | null | undefined;
  };
  currentTime: Date;
}): void {
  const { extendDays, planId, requestedStatus, current, patch, currentTime } = input;
  const nextStatus = patch.status ?? current.status;
  if (extendDays !== undefined) {
    const addMs = extendDays * DAY_MS;
    if (nextStatus === 'TRIAL' || (nextStatus === 'EXPIRED' && !current.currentPeriodEnd)) {
      patch.trialEndsAt = new Date(
        Math.max(current.trialEndsAt.getTime(), currentTime.getTime()) + addMs,
      );
      patch.status = 'TRIAL';
    } else {
      const baseEnd = patch.currentPeriodEnd ?? current.currentPeriodEnd;
      patch.currentPeriodStart =
        patch.currentPeriodStart ?? current.currentPeriodStart ?? currentTime;
      patch.currentPeriodEnd = new Date(
        Math.max(baseEnd ? baseEnd.getTime() : 0, currentTime.getTime()) + addMs,
      );
      patch.status = 'ACTIVE';
    }
    return;
  }
  if (!planId && requestedStatus === 'ACTIVE') {
    if (!current.currentPeriodEnd || current.currentPeriodEnd <= currentTime) {
      const cycle = patch.billingCycle ?? current.billingCycle;
      patch.currentPeriodStart = currentTime;
      patch.currentPeriodEnd = new Date(
        currentTime.getTime() + (cycle === 'YEARLY' ? 365 : 30) * DAY_MS,
      );
    }
  } else if (!planId && requestedStatus === 'TRIAL' && current.trialEndsAt <= currentTime) {
    patch.trialEndsAt = new Date(currentTime.getTime() + 30 * DAY_MS);
  }
}
