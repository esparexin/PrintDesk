import type { CleanupJobStatus } from '@printdesk/contracts';

export interface CleanupJobRecord {
  id: string;
  shopId: string;
  orderId: string;
  orderPrefix: string;
  status: CleanupJobStatus;
  attempts: number;
  nextRetryAt: Date;
  claimToken?: string | null;
  leaseUntil?: Date | null;
  verifiedEmpty: boolean;
  completedAt: Date | null;
  lastErrorSafe: string | null;
}

export interface CleanupJobRepository {
  listExpiredOrdersNeedingCleanup(
    now: Date,
    limit: number,
  ): Promise<import('./orderInterfaces.js').OrderRecord[]>;
  enqueueCleanupJobIdempotent(input: {
    shopId: string;
    orderId: string;
    orderPrefix: string;
    runAt: Date;
  }): Promise<CleanupJobRecord>;
  claimDueCleanupJobs(now: Date, limit: number): Promise<CleanupJobRecord[]>;
  claimDueCleanupJobAtomically(
    now: Date,
    leaseUntil: Date,
    claimToken: string,
  ): Promise<CleanupJobRecord | null>;
  recordCleanupRetry(
    jobId: string,
    errorSafe: string,
    nextRetryAt: Date,
    expectedClaimToken?: string,
  ): Promise<boolean>;
  markCleanupVerified(
    jobId: string,
    orderId: string,
    completedAt: Date,
    expectedClaimToken?: string,
  ): Promise<boolean>;
}
