'use client';

import type { OperatorOrderDetailDto, OrderStatus } from '@printdesk/contracts';
import { getContextualStatusActions, isOrderExpired } from '../../lib/operatorOrderState';
import * as fmt from '../../lib/orderFormatting';
import { Button } from '../ui/Button';
import { LoadingState } from '../ui/LoadingState';
import { Panel } from '../ui/Panel';
import { StatusBanner } from '../ui/StatusBanner';
import { StickyActionFooter } from '../ui/StickyActionFooter';
import { OrderDetailFileList } from './OrderDetailFileList';

export interface OrderDetailPanelProps {
  order: OperatorOrderDetailDto | null;
  selectedFileIds: readonly string[];
  loading: boolean;
  mutatingStatus: boolean;
  error: string | null;
  nowMs: number;
  getFileStreamUrl: (fileId: string) => string;
  onBackToQueue: () => void;
  onRetryDetail: () => void;
  onToggleFile: (fileId: string) => void;
  onToggleAllFiles: () => void;
  onStatusTransition: (status: OrderStatus) => void;
  onOpenPrint?: (() => void) | undefined;
}

/** Operator request inspection panel: instructions, expiry, files, print trigger, and status actions. */
export function OrderDetailPanel(props: OrderDetailPanelProps) {
  const { order, selectedFileIds, loading, mutatingStatus, error, nowMs } = props;
  if (loading) return <LoadingState message="Loading request details…" />;
  if (error) {
    return (
      <Panel className="flex flex-col gap-3">
        <StatusBanner tone="error" message={error} />
        <div className="flex gap-2">
          <Button variant="secondary" onClick={props.onRetryDetail}>
            Try again
          </Button>
          <Button variant="secondary" onClick={props.onBackToQueue} className="lg:hidden">
            Back
          </Button>
        </div>
      </Panel>
    );
  }
  if (!order) {
    return (
      <Panel className="hidden text-sm text-[var(--color-text-secondary)] lg:block">
        Select a print request from the queue to inspect files and update pickup status.
      </Panel>
    );
  }

  const expired = isOrderExpired(order.expiresAt, nowMs);
  const actions = getContextualStatusActions(order.status);
  const canPrint = Boolean(props.onOpenPrint && !expired && selectedFileIds.length > 0);
  const summaryText = `${order.orderNumber} · ${fmt.ORDER_STATUS_INFO[order.status].label}`;

  return (
    <Panel className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2 border-b border-[var(--color-border-subtle)] pb-3">
        <div>
          <p className="text-xs font-medium text-[var(--color-text-secondary)]">
            {order.customerName}
          </p>
          <h2 className="tabular-nums text-xl font-bold text-[var(--color-text-primary)]">
            {order.orderNumber}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[var(--color-accent)]">
            {fmt.ORDER_STATUS_INFO[order.status].label}
          </span>
          <Button variant="secondary" onClick={props.onBackToQueue} className="lg:hidden">
            Back
          </Button>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 text-xs">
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

      <div className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-3 text-sm">
        <p className="text-xs font-medium text-[var(--color-text-secondary)]">Print instructions</p>
        <p className="mt-1 whitespace-pre-wrap text-[var(--color-text-primary)]">
          {order.printInstructions || 'No special print instructions.'}
        </p>
      </div>

      <OrderDetailFileList
        files={order.files}
        selectedFileIds={selectedFileIds}
        expired={expired}
        getFileStreamUrl={props.getFileStreamUrl}
        onToggleFile={props.onToggleFile}
        onToggleAllFiles={props.onToggleAllFiles}
      />

      {(canPrint || actions.length > 0) && (
        <StickyActionFooter summary={summaryText}>
          {canPrint && (
            <Button variant="primary" onClick={props.onOpenPrint} className="w-full sm:w-auto">
              Print Selected ({selectedFileIds.length})
            </Button>
          )}
          {actions.map((act) => (
            <Button
              key={act.toStatus}
              variant={!canPrint && act.isPrimary ? 'primary' : 'secondary'}
              disabled={mutatingStatus}
              onClick={() => props.onStatusTransition(act.toStatus)}
              className="w-full sm:w-auto"
            >
              {mutatingStatus ? 'Updating…' : act.label}
            </Button>
          ))}
        </StickyActionFooter>
      )}
    </Panel>
  );
}
