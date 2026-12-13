import {
  computeTrialWindow,
  SUBSCRIPTION_POLICY,
  type OwnerSubscriptionStatus,
  type PlanStatus,
} from '@printdesk/contracts';
import type {
  OwnerSubscriptionRecord,
  OwnerSubscriptionRepository,
  SubscriptionPlanRecord,
  SubscriptionPlanRepository,
} from '@printdesk/server-core';

export function createInMemorySubscriptionPersistence(
  nextId: (prefix: string) => string,
  getNow: () => Date,
): {
  plans: SubscriptionPlanRepository;
  subscriptions: OwnerSubscriptionRepository;
} {
  const planMap = new Map<string, SubscriptionPlanRecord>();
  const subByOwner = new Map<string, OwnerSubscriptionRecord>();

  const plans: SubscriptionPlanRepository = {
    listAll: async () =>
      [...planMap.values()].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    listPublished: async () => [...planMap.values()].filter((p) => p.status === 'PUBLISHED'),
    findById: async (planId) => {
      const p = planMap.get(planId);
      return p ? { ...p } : null;
    },
    async create(input) {
      for (const existing of planMap.values()) {
        if (existing.code === input.code) {
          throw Object.assign(new Error('Duplicate plan code'), { code: 11000 });
        }
      }
      const now = getNow();
      const rec: SubscriptionPlanRecord = {
        id: nextId('plan'),
        code: input.code,
        name: input.name,
        description: input.description ?? '',
        status: 'DRAFT',
        currency: SUBSCRIPTION_POLICY.currency,
        monthlyPriceMinor: input.monthlyPriceMinor,
        yearlyPriceMinor: input.yearlyPriceMinor,
        maxShopsPerOwner: input.maxShopsPerOwner,
        maxStaffPerOwner: input.maxStaffPerOwner,
        publishedAt: null,
        archivedAt: null,
        createdByUserId: input.actorUserId,
        updatedByUserId: input.actorUserId,
        createdAt: now,
        updatedAt: now,
      };
      planMap.set(rec.id, rec);
      return { ...rec };
    },
    async update(planId, input) {
      const p = planMap.get(planId);
      if (!p) return null;
      if (input.name !== undefined) p.name = input.name;
      if (input.description !== undefined) p.description = input.description;
      if (input.monthlyPriceMinor !== undefined) p.monthlyPriceMinor = input.monthlyPriceMinor;
      if (input.yearlyPriceMinor !== undefined) p.yearlyPriceMinor = input.yearlyPriceMinor;
      if (input.maxShopsPerOwner !== undefined) p.maxShopsPerOwner = input.maxShopsPerOwner;
      if (input.maxStaffPerOwner !== undefined) p.maxStaffPerOwner = input.maxStaffPerOwner;
      p.updatedByUserId = input.actorUserId;
      p.updatedAt = getNow();
      return { ...p };
    },
    async updateStatus(planId, status: PlanStatus, actorUserId, now) {
      const p = planMap.get(planId);
      if (!p) return null;
      p.status = status;
      if (status === 'PUBLISHED') p.publishedAt = p.publishedAt ?? now;
      if (status === 'ARCHIVED') p.archivedAt = now;
      p.updatedByUserId = actorUserId;
      p.updatedAt = now;
      return { ...p };
    },
  };

  const subscriptions: OwnerSubscriptionRepository = {
    findByOwnerUserId: async (ownerUserId) => {
      const sub = subByOwner.get(ownerUserId);
      return sub ? { ...sub } : null;
    },
    listByOwnerUserIds: async (ownerUserIds) =>
      ownerUserIds.map((id) => subByOwner.get(id)).filter((s): s is OwnerSubscriptionRecord => !!s),
    listAll: async () =>
      [...subByOwner.values()].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()),
    async ensureTrialForOwner(ownerUserId, start = getNow()) {
      const existing = subByOwner.get(ownerUserId);
      if (existing) return { ...existing };
      const window = computeTrialWindow(start);
      const rec: OwnerSubscriptionRecord = {
        id: nextId('sub'),
        ownerUserId,
        createdAt: start,
        updatedAt: start,
        updatedByUserId: null,
        planId: null,
        planCode: null,
        planName: 'Free Trial',
        status: 'TRIAL' as OwnerSubscriptionStatus,
        billingCycle: 'TRIAL',
        currency: SUBSCRIPTION_POLICY.currency,
        lockedPriceMinor: null,
        currentPeriodStart: null,
        currentPeriodEnd: null,
        maxShopsPerOwner: SUBSCRIPTION_POLICY.defaultTrialMaxShopsPerOwner,
        maxStaffPerOwner: SUBSCRIPTION_POLICY.defaultTrialMaxStaffPerOwner,
        ...window,
      };
      subByOwner.set(ownerUserId, rec);
      return { ...rec };
    },
    async updateForOwner(ownerUserId, patch) {
      const sub = subByOwner.get(ownerUserId);
      if (!sub) return null;
      if (patch.planId !== undefined) sub.planId = patch.planId;
      if (patch.planCode !== undefined) sub.planCode = patch.planCode;
      if (patch.planName !== undefined) sub.planName = patch.planName;
      if (patch.status !== undefined) sub.status = patch.status;
      if (patch.billingCycle !== undefined) sub.billingCycle = patch.billingCycle;
      if (patch.lockedPriceMinor !== undefined) sub.lockedPriceMinor = patch.lockedPriceMinor;
      if (patch.maxShopsPerOwner !== undefined) sub.maxShopsPerOwner = patch.maxShopsPerOwner;
      if (patch.maxStaffPerOwner !== undefined) sub.maxStaffPerOwner = patch.maxStaffPerOwner;
      if (patch.trialEndsAt !== undefined) sub.trialEndsAt = patch.trialEndsAt;
      if (patch.currentPeriodStart !== undefined) sub.currentPeriodStart = patch.currentPeriodStart;
      if (patch.currentPeriodEnd !== undefined) sub.currentPeriodEnd = patch.currentPeriodEnd;
      if (patch.actorUserId !== undefined) sub.updatedByUserId = patch.actorUserId;
      sub.updatedAt = getNow();
      return { ...sub };
    },
  };

  return { plans, subscriptions };
}
