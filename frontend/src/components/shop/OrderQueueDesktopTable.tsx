'use client';

import type { OperatorOrderSummaryDto } from '@printdesk/contracts';
import { isOrderExpired } from '../../lib/operatorOrderState';
import {
  ORDER_STATUS_BADGE_TONE,
  ORDER_STATUS_INFO,
  formatLocalDateTime,
  formatRemainingCountdown,
} from '../../lib/orderFormatting';
import { DataTable, type DataTableColumn } from '../ui/DataTable';
import { StatusBadge } from '../ui/StatusBadge';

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
  const columns: readonly DataTableColumn<OperatorOrderSummaryDto>[] = [
    {
      key: 'request',
      header: 'Request',
      cellClassName: 'whitespace-nowrap font-semibold tabular-nums',
      renderCell: (item) => (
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
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      cellClassName: 'max-w-[130px] truncate text-[var(--color-text-primary)]',
      renderCell: (item) => item.customerName,
    },
    {
      key: 'files',
      header: 'Files',
      cellClassName: 'whitespace-nowrap tabular-nums text-[var(--color-text-secondary)]',
      renderCell: (item) => item.filesCount,
    },
    {
      key: 'received',
      header: 'Received',
      headerClassName: 'hidden xl:table-cell',
      cellClassName:
        'hidden whitespace-nowrap text-xs text-[var(--color-text-secondary)] xl:table-cell',
      renderCell: (item) => formatLocalDateTime(item.uploadCompletedAt),
    },
    {
      key: 'expires',
      header: 'Expires',
      cellClassName: 'whitespace-nowrap text-xs tabular-nums',
      renderCell: (item) => {
        const expired = isOrderExpired(item.expiresAt, nowMs);
        const urgent = !expired && Date.parse(item.expiresAt) - nowMs <= 3_600_000;
        return (
          <span
            className={
              expired
                ? 'font-medium text-[var(--color-danger)]'
                : urgent
                  ? 'font-medium text-[var(--color-warning)]'
                  : 'text-[var(--color-text-secondary)]'
            }
          >
            {formatRemainingCountdown(item.expiresAt, nowMs)}
          </span>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      cellClassName: 'whitespace-nowrap',
      renderCell: (item) => (
        <StatusBadge tone={ORDER_STATUS_BADGE_TONE[item.status]}>
          {ORDER_STATUS_INFO[item.status].label}
        </StatusBadge>
      ),
    },
  ];

  return (
    <DataTable
      caption="Shop print requests queue"
      columns={columns}
      rows={items}
      getRowKey={(item) => item.id}
      selectedKey={selectedOrderId}
      onRowClick={(item) => onSelectOrder(item.id)}
      density="compact"
      className="hidden md:block"
    />
  );
}
