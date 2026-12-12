import { z } from 'zod';

/**
 * Approved order lifecycle statuses.
 * Independent from layout print status and file expiry.
 */
export const ORDER_STATUSES = ['RECEIVED', 'IN_PROGRESS', 'READY_FOR_PICKUP', 'COLLECTED'] as const;

export const OrderStatusSchema = z.enum(ORDER_STATUSES);
export type OrderStatus = z.infer<typeof OrderStatusSchema>;

/**
 * Approved saved-layout print statuses.
 */
export const LAYOUT_PRINT_STATUSES = ['PENDING_PRINT', 'PRINTED'] as const;

export const LayoutPrintStatusSchema = z.enum(LAYOUT_PRINT_STATUSES);
export type LayoutPrintStatus = z.infer<typeof LayoutPrintStatusSchema>;
