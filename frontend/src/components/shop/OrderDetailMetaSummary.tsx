'use client';

import type { OperatorOrderDetailDto } from '@printdesk/contracts';
import * as fmt from '../../lib/orderFormatting';
import { Button } from '../ui/Button';
import { StatusBadge } from '../ui/StatusBadge';

export interface OrderDetailMetaSummaryProps {
  order: OperatorOrderDetailDto;
  expired: boolean;
  nowMs: number;
  onBackToQueue: () => void;
}

/** Order identity, retention countdown, and customer print instructions summary block. */
export function OrderDetailMetaSummary({
  order,
  expired,
  nowMs,
  onBackToQueue,
}: OrderDetailMetaSummaryProps) {
  return (
    <>
      <div className="flex items-start justify-between gap-2 border-b border-[var(--color-border-subtle)] pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 lg:hidden">
            <Button variant="secondary" size="sm" onClick={onBackToQueue}>
              ← Queue
            </Button>
          </div>
          <p className="mt-1.5 truncate text-xs font-medium text-[var(--color-text-secondary)] lg:mt-0">
            {order.customerName}
          </p>
          <h2 className="tabular-nums text-xl font-bold text-[var(--color-text-primary)]">
            {order.orderNumber}
          </h2>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <StatusBadge tone={fmt.ORDER_STATUS_BADGE_TONE[order.status]}>
            {fmt.ORDER_STATUS_INFO[order.status].label}
          </StatusBadge>
          {order.downloadAuthorized && !expired && (
            <StatusBadge tone="success">Downloads enabled</StatusBadge>
          )}
        </div>
      </div>

      <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2 sm:gap-3">
        <div>
          <dt className="text-[var(--color-text-secondary)]">Received</dt>
          <dd className="font-medium text-[var(--color-text-primary)]">
            {fmt.formatLocalDateTime(order.uploadCompletedAt)}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--color-text-secondary)]">File retention</dt>
          <dd
            className={`font-medium tabular-nums ${expired ? 'text-[var(--color-danger)]' : 'text-[var(--color-text-primary)]'}`}
          >
            {expired
              ? `Expired (${fmt.formatLocalDateTime(order.expiresAt)})`
              : `${fmt.formatRemainingCountdown(order.expiresAt, nowMs)} (${fmt.formatLocalDateTime(order.expiresAt)})`}
          </dd>
        </div>
      </dl>

      <div
        className={`rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-3 text-sm ${
          order.printInstructions ? 'border-l-2 border-l-[var(--color-accent)]' : ''
        }`}
      >
        <p className="text-xs font-medium text-[var(--color-text-secondary)]">Print instructions</p>
        <p
          className={`mt-1 whitespace-pre-wrap ${
            order.printInstructions
              ? 'text-[var(--color-text-primary)]'
              : 'text-[var(--color-text-secondary)]'
          }`}
        >
          {order.printInstructions || 'No special print instructions.'}
        </p>
      </div>
    </>
  );
}
