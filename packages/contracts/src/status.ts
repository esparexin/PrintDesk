import { z } from 'zod';

/**
 * Approved order lifecycle statuses.
 * Independent from layout print status and file expiry.
 */
export const ORDER_STATUSES = ['RECEIVED', 'IN_PROGRESS', 'READY_FOR_PICKUP', 'COLLECTED'] as const;

export const OrderStatusSchema = z.enum(ORDER_STATUSES);
export type OrderStatus = z.infer<typeof OrderStatusSchema>;

/**
 * Valid contextual operator pickup transitions (forward lifecycle without altering expiry).
 */
export const ALLOWED_ORDER_STATUS_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  RECEIVED: ['IN_PROGRESS', 'READY_FOR_PICKUP'],
  IN_PROGRESS: ['READY_FOR_PICKUP'],
  READY_FOR_PICKUP: ['COLLECTED'],
  COLLECTED: [],
};

export function isValidOrderStatusTransition(
  fromStatus: OrderStatus,
  toStatus: OrderStatus,
): boolean {
  return ALLOWED_ORDER_STATUS_TRANSITIONS[fromStatus].includes(toStatus);
}

export function getNextOrderStatusTransitions(currentStatus: OrderStatus): readonly OrderStatus[] {
  return ALLOWED_ORDER_STATUS_TRANSITIONS[currentStatus];
}

/**
 * Approved saved-layout print statuses.
 */
export const LAYOUT_PRINT_STATUSES = ['PENDING_PRINT', 'PRINTED'] as const;

export const LayoutPrintStatusSchema = z.enum(LAYOUT_PRINT_STATUSES);
export type LayoutPrintStatus = z.infer<typeof LayoutPrintStatusSchema>;

export const UPLOAD_SESSION_STATUSES = [
  'INITIATED',
  'COMMITTING',
  'COMPLETED',
  'EXPIRED',
  'ABANDONED',
] as const;
export const UploadSessionStatusSchema = z.enum(UPLOAD_SESSION_STATUSES);
export type UploadSessionStatus = z.infer<typeof UploadSessionStatusSchema>;

export const STORAGE_CLEANUP_STATUSES = ['NONE', 'PENDING', 'VERIFIED', 'FAILED'] as const;
export const StorageCleanupStatusSchema = z.enum(STORAGE_CLEANUP_STATUSES);
export type StorageCleanupStatus = z.infer<typeof StorageCleanupStatusSchema>;

export const CLEANUP_JOB_STATUSES = ['PENDING', 'RETRYING', 'COMPLETED', 'FAILED'] as const;
export const CleanupJobStatusSchema = z.enum(CLEANUP_JOB_STATUSES);
export type CleanupJobStatus = z.infer<typeof CleanupJobStatusSchema>;

export const ORDER_EVENT_ACTORS = ['CUSTOMER', 'OPERATOR', 'WORKER', 'SYSTEM'] as const;
export const OrderEventActorSchema = z.enum(ORDER_EVENT_ACTORS);
export type OrderEventActor = z.infer<typeof OrderEventActorSchema>;

export const ORDER_NUMBER_PREFIX = 'PD' as const;
export const ORDER_NUMBER_START = 1001 as const;
export const OrderNumberSchema = z.string().regex(/^PD-\d{4,}$/);

/**
 * Formats a 1-based atomic per-shop sequence into PD-1001, PD-1002, etc.
 */
export function formatShopOrderNumber(sequenceNumber: number): string {
  if (!Number.isInteger(sequenceNumber) || sequenceNumber < 1) {
    throw new RangeError('Order sequence number must be a positive integer');
  }
  return `${ORDER_NUMBER_PREFIX}-${ORDER_NUMBER_START - 1 + sequenceNumber}`;
}
