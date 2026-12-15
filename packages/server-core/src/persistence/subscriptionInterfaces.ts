import type {
  BillingCycle,
  CreateSubscriptionPlanInput,
  OwnerSubscriptionStatus,
  PlanStatus,
  SUBSCRIPTION_POLICY,
  UpdateSubscriptionPlanInput,
} from '@printdesk/contracts';

export interface SubscriptionPlanBase<TUserId> {
  code: string;
  name: string;
  description: string;
  status: PlanStatus;
  currency: typeof SUBSCRIPTION_POLICY.currency;
  monthlyPriceMinor: number;
  yearlyPriceMinor: number;
  maxShopsPerOwner: number;
  maxStaffPerOwner: number;
  publishedAt: Date | null;
  archivedAt: Date | null;
  createdByUserId: TUserId;
  updatedByUserId: TUserId;
  createdAt: Date;
  updatedAt: Date;
}

export interface SubscriptionPlanRecord extends SubscriptionPlanBase<string> {
  id: string;
}

export interface OwnerSubscriptionBase<TObjectId> {
  ownerUserId: TObjectId;
  planId: TObjectId | null;
  planCode: string | null;
  planName: string;
  status: OwnerSubscriptionStatus;
  billingCycle: BillingCycle;
  currency: typeof SUBSCRIPTION_POLICY.currency;
  lockedPriceMinor: number | null;
  maxShopsPerOwner: number;
  maxStaffPerOwner: number;
  trialStartedAt: Date;
  trialEndsAt: Date;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  updatedByUserId: TObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface OwnerSubscriptionRecord extends OwnerSubscriptionBase<string> {
  id: string;
}

export interface SubscriptionPlanRepository {
  listAll(): Promise<SubscriptionPlanRecord[]>;
  listPublished(): Promise<SubscriptionPlanRecord[]>;
  findById(planId: string): Promise<SubscriptionPlanRecord | null>;
  create(
    input: CreateSubscriptionPlanInput & { actorUserId: string },
  ): Promise<SubscriptionPlanRecord>;
  update(
    planId: string,
    input: UpdateSubscriptionPlanInput & { actorUserId: string },
  ): Promise<SubscriptionPlanRecord | null>;
  updateStatus(
    planId: string,
    status: PlanStatus,
    actorUserId: string,
    now: Date,
  ): Promise<SubscriptionPlanRecord | null>;
}

export interface UpdateOwnerSubscriptionRecordPatch {
  planId?: string | null | undefined;
  planCode?: string | null | undefined;
  planName?: string | undefined;
  status?: OwnerSubscriptionStatus | undefined;
  billingCycle?: BillingCycle | undefined;
  lockedPriceMinor?: number | null | undefined;
  maxShopsPerOwner?: number | undefined;
  maxStaffPerOwner?: number | undefined;
  trialEndsAt?: Date | undefined;
  currentPeriodStart?: Date | null | undefined;
  currentPeriodEnd?: Date | null | undefined;
  actorUserId?: string | null | undefined;
}

export interface OwnerSubscriptionRepository {
  findByOwnerUserId(ownerUserId: string): Promise<OwnerSubscriptionRecord | null>;
  listByOwnerUserIds(ownerUserIds: readonly string[]): Promise<OwnerSubscriptionRecord[]>;
  listAll(): Promise<OwnerSubscriptionRecord[]>;
  listPaged?(query: {
    page: number;
    limit: number;
    search?: string | undefined;
    now: Date;
  }): Promise<{ items: OwnerSubscriptionRecord[]; total: number }>;
  ensureTrialForOwner(ownerUserId: string, now?: Date): Promise<OwnerSubscriptionRecord>;
  updateForOwner(
    ownerUserId: string,
    patch: UpdateOwnerSubscriptionRecordPatch,
  ): Promise<OwnerSubscriptionRecord | null>;
}
