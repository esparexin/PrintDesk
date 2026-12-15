import {
  AdminListQuerySchema,
  AdminUpdateOwnerSubscriptionSchema,
  computeTrialWindow,
  createPaginationMeta,
  CreateSubscriptionPlanSchema,
  UpdateSubscriptionPlanSchema,
  type OwnerSubscriptionDto,
  type PlanStatus,
  type SubscriptionPlanDto,
  type SubscriptionPlanListResponse,
} from '@printdesk/contracts';
import {
  createConflictError,
  createNotFoundError,
  parseWithSchema,
  type OwnerSubscriptionRepository,
  type SubscriptionPlanRepository,
  type UpdateOwnerSubscriptionRecordPatch,
} from '@printdesk/server-core';
import { filterAndPaginate, type AdminRepository } from '../repositories/admin.repo.js';
import type { AuthRepositories } from '../repositories/interfaces.js';
import {
  DAY_MS,
  ensureOwnerSubsByIds,
  recordSuperAdminAudit,
  toOwnerSubscriptionDto,
  toPlanDto,
} from './adminMappers.js';

export interface AdminPlanActionsDeps {
  adminRepos: Pick<AdminRepository, 'getPlatformCounts'>;
  planRepos: SubscriptionPlanRepository;
  subscriptionRepos: OwnerSubscriptionRepository;
  authRepos: Pick<AuthRepositories, 'findUserById' | 'recordAudit'>;
  now: () => Date;
}

function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code: unknown }).code === 11000
  );
}

/**
 * Creates Super Admin plan lifecycle and owner subscription management actions.
 */
export function createAdminPlanAndSubscriptionActions(deps: AdminPlanActionsDeps) {
  const audit = (actorId: string, action: string, targetType: string, targetId: string) =>
    recordSuperAdminAudit(deps.authRepos, actorId, action, targetType, targetId);

  async function transitionPlanStatus(
    planId: string,
    actorUserId: string,
    nextStatus: Extract<PlanStatus, 'PUBLISHED' | 'ARCHIVED'>,
  ): Promise<SubscriptionPlanDto> {
    const existing = await deps.planRepos.findById(planId);
    if (!existing) throw createNotFoundError('Subscription plan not found');
    if (nextStatus === 'PUBLISHED' && existing.status === 'ARCHIVED') {
      throw createConflictError('Archived plans cannot be published');
    }
    const updated = await deps.planRepos.updateStatus(planId, nextStatus, actorUserId, deps.now());
    if (!updated) throw createNotFoundError('Subscription plan not found');
    await audit(
      actorUserId,
      nextStatus === 'PUBLISHED' ? 'ADMIN_PLAN_PUBLISHED' : 'ADMIN_PLAN_ARCHIVED',
      'SUBSCRIPTION_PLAN',
      updated.id,
    );
    return toPlanDto(updated);
  }

  return {
    async listPlans(): Promise<SubscriptionPlanListResponse> {
      return { items: (await deps.planRepos.listAll()).map(toPlanDto) };
    },

    async createPlan(actorUserId: string, rawInput: unknown): Promise<SubscriptionPlanDto> {
      const input = parseWithSchema(CreateSubscriptionPlanSchema, rawInput);
      try {
        const created = await deps.planRepos.create({ ...input, actorUserId });
        await audit(actorUserId, 'ADMIN_PLAN_CREATED', 'SUBSCRIPTION_PLAN', created.id);
        return toPlanDto(created);
      } catch (err) {
        if (isDuplicateKeyError(err)) {
          throw createConflictError('A subscription plan with this code already exists');
        }
        throw err;
      }
    },

    async updatePlan(
      planId: string,
      actorUserId: string,
      rawInput: unknown,
    ): Promise<SubscriptionPlanDto> {
      const input = parseWithSchema(UpdateSubscriptionPlanSchema, rawInput);
      const existing = await deps.planRepos.findById(planId);
      if (!existing) throw createNotFoundError('Subscription plan not found');
      if (existing.status === 'ARCHIVED') {
        throw createConflictError('Archived subscription plans cannot be edited');
      }
      const updated = await deps.planRepos.update(planId, { ...input, actorUserId });
      if (!updated) throw createNotFoundError('Subscription plan not found');
      await audit(actorUserId, 'ADMIN_PLAN_UPDATED', 'SUBSCRIPTION_PLAN', updated.id);
      return toPlanDto(updated);
    },

    publishPlan: (planId: string, actorUserId: string) =>
      transitionPlanStatus(planId, actorUserId, 'PUBLISHED'),
    archivePlan: (planId: string, actorUserId: string) =>
      transitionPlanStatus(planId, actorUserId, 'ARCHIVED'),

    async listSubscriptions(rawQuery: unknown) {
      const query = parseWithSchema(AdminListQuerySchema, rawQuery);
      const currentTime = deps.now();
      const counts = await deps.adminRepos.getPlatformCounts();
      await ensureOwnerSubsByIds(deps.subscriptionRepos, counts.owners);
      if (deps.subscriptionRepos.listPaged) {
        const paged = await deps.subscriptionRepos.listPaged({
          page: query.page,
          limit: query.limit,
          ...(query.search ? { search: query.search } : {}),
          now: currentTime,
        });
        return {
          items: paged.items.map((sub) => toOwnerSubscriptionDto(sub, currentTime.getTime())),
          pagination: createPaginationMeta(query.page, query.limit, paged.total),
        };
      }
      const all = await deps.subscriptionRepos.listAll();
      const mapped = all.map((sub) => toOwnerSubscriptionDto(sub, currentTime.getTime()));
      const paged = filterAndPaginate(mapped, query, (item) => [
        item.planName,
        item.planCode,
        item.status,
        item.ownerUserId,
      ]);
      return {
        items: paged.items,
        pagination: createPaginationMeta(query.page, query.limit, paged.total),
      };
    },

    async updateOwnerSubscription(
      ownerUserId: string,
      actorUserId: string,
      rawInput: unknown,
    ): Promise<OwnerSubscriptionDto> {
      const input = parseWithSchema(AdminUpdateOwnerSubscriptionSchema, rawInput);
      const owner = await deps.authRepos.findUserById(ownerUserId);
      if (!owner) throw createNotFoundError('Owner user not found');

      const currentTime = deps.now();
      let current = await deps.subscriptionRepos.findByOwnerUserId(ownerUserId);
      if (!current) {
        current = await deps.subscriptionRepos.ensureTrialForOwner(ownerUserId, currentTime);
      }

      if (input.status === 'EXPIRED' && input.extendDays !== undefined) {
        throw createConflictError(
          'Cannot extend days while setting subscription status to EXPIRED',
        );
      }

      const patch: UpdateOwnerSubscriptionRecordPatch = { actorUserId };
      if (input.planId) {
        const plan = await deps.planRepos.findById(input.planId);
        if (!plan) throw createNotFoundError('Subscription plan not found');
        if (plan.status !== 'PUBLISHED') {
          throw createConflictError('Only published plans can be assigned');
        }
        const cycle =
          input.billingCycle ?? (current.billingCycle === 'YEARLY' ? 'YEARLY' : 'MONTHLY');
        if (cycle === 'TRIAL') {
          throw createConflictError('Assign a MONTHLY or YEARLY billing cycle for paid plans');
        }
        const days = cycle === 'YEARLY' ? 365 : 30;
        patch.planId = plan.id;
        patch.planCode = plan.code;
        patch.planName = plan.name;
        patch.billingCycle = cycle;
        patch.lockedPriceMinor =
          cycle === 'YEARLY' ? plan.yearlyPriceMinor : plan.monthlyPriceMinor;
        patch.maxShopsPerOwner = plan.maxShopsPerOwner;
        patch.maxStaffPerOwner = input.maxStaffPerOwner ?? plan.maxStaffPerOwner;
        patch.status = input.status ?? 'ACTIVE';
        patch.currentPeriodStart = currentTime;
        patch.currentPeriodEnd = new Date(currentTime.getTime() + days * DAY_MS);
      } else {
        if (input.billingCycle !== undefined) patch.billingCycle = input.billingCycle;
        if (input.maxStaffPerOwner !== undefined) patch.maxStaffPerOwner = input.maxStaffPerOwner;
        if (input.status !== undefined) patch.status = input.status;
      }

      const nextStatus = patch.status ?? current.status;
      if (input.extendDays !== undefined) {
        const addMs = input.extendDays * DAY_MS;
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
      } else if (!input.planId && input.status === 'ACTIVE') {
        if (!current.currentPeriodEnd || current.currentPeriodEnd <= currentTime) {
          const cycle = patch.billingCycle ?? current.billingCycle;
          patch.currentPeriodStart = currentTime;
          patch.currentPeriodEnd = new Date(
            currentTime.getTime() + (cycle === 'YEARLY' ? 365 : 30) * DAY_MS,
          );
        }
      } else if (!input.planId && input.status === 'TRIAL' && current.trialEndsAt <= currentTime) {
        patch.trialEndsAt = computeTrialWindow(currentTime).trialEndsAt;
      }

      const updated = await deps.subscriptionRepos.updateForOwner(ownerUserId, patch);
      if (!updated) throw createNotFoundError('Owner subscription not found');
      await audit(
        actorUserId,
        'ADMIN_OWNER_SUBSCRIPTION_UPDATED',
        'OWNER_SUBSCRIPTION',
        ownerUserId,
      );
      return toOwnerSubscriptionDto(updated, currentTime.getTime());
    },
  };
}
