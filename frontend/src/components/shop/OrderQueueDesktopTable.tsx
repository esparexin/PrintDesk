'use client';

import type { OperatorOrderSummaryDto } from '@printdesk/contracts';
import { isOrderExpired } from '../../lib/operatorOrderState';
import {
  ORDER_STATUS_INFO,
  formatLocalDateTime,
  formatRemainingCountdown,
} from '../../lib/orderFormatting';

export interface OrderQueueDesktopTableProps {
  items: readonly OperatorOrderSummaryDto[];
  selectedOrderId: string | null;
  nowMs: number;
  onSelectOrder: (orderId: string) => void;
}

/** Desktop operational table view displaying request summaries and countdowns. */
export function OrderQueueDesktopTable({
  items,
  selectedOrderId,
  nowMs,
  onSelectOrder,
}: OrderQueueDesktopTableProps) {
  return (
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] text-[11px] uppercase tracking-wide text-[var(--color-text-secondary)]">
          <tr>
            <th className="whitespace-nowrap py-2.5 pl-3.5 pr-2 font-medium">Request</th>
            <th className="whitespace-nowrap px-2 py-2.5 font-medium">Customer</th>
            <th className="whitespace-nowrap px-2 py-2.5 font-medium">Files</th>
            <th className="hidden whitespace-nowrap px-2 py-2.5 font-medium xl:table-cell">
              Received
            </th>
            <th className="whitespace-nowrap px-2 py-2.5 font-medium">Expires</th>
            <th className="whitespace-nowrap pl-2 pr-3.5 py-2.5 font-medium">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-border-subtle)] text-[13px]">
          {items.map((item) => {
            const selected = item.id === selectedOrderId;
            const expired = isOrderExpired(item.expiresAt, nowMs);
            return (
              <tr
                key={item.id}
                onClick={() => onSelectOrder(item.id)}
                className={`cursor-pointer transition-colors hover:bg-[var(--color-surface-subtle)] ${
                  selected ? 'bg-[var(--color-accent-subtle)]' : ''
                }`}
              >
                <td className="whitespace-nowrap py-2.5 pl-3.5 pr-2 font-semibold tabular-nums">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectOrder(item.id);
                    }}
                    className="cursor-pointer whitespace-nowrap text-left text-[var(--color-text-primary)] underline-offset-2 hover:underline"
                  >
                    {item.orderNumber}
                  </button>
                </td>
                <td className="max-w-[130px] truncate px-2 py-2.5 text-[var(--color-text-primary)]">
                  {item.customerName}
                </td>
                <td className="whitespace-nowrap px-2 py-2.5 tabular-nums text-[var(--color-text-secondary)]">
                  {item.filesCount}
                </td>
                <td className="hidden whitespace-nowrap px-2 py-2.5 text-xs text-[var(--color-text-secondary)] xl:table-cell">
                  {formatLocalDateTime(item.uploadCompletedAt)}
                </td>
                <td
                  className={`whitespace-nowrap px-2 py-2.5 text-xs tabular-nums ${
                    expired
                      ? 'font-medium text-[var(--color-danger)]'
                      : 'text-[var(--color-text-secondary)]'
                  }`}
                >
                  {formatRemainingCountdown(item.expiresAt, nowMs)}
                </td>
                <td className="whitespace-nowrap py-2.5 pl-2 pr-3.5 text-xs font-medium text-[var(--color-text-primary)]">
                  {ORDER_STATUS_INFO[item.status].label}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
