'use client';

import type { OperatorOrderDetailDto, OrderStatus } from '@printdesk/contracts';
import { useOrderPrintWorkspace } from '../../hooks/useOrderPrintWorkspace';
import { getContextualStatusActions, isOrderExpired } from '../../lib/operatorOrderState';
import * as fmt from '../../lib/orderFormatting';
import { getPrintPrimaryCtaLabel } from '../../lib/print/printWorkspaceState';
import { Button } from '../ui/Button';
import { Panel } from '../ui/Panel';
import { StatusBadge } from '../ui/StatusBadge';
import { StatusBanner } from '../ui/StatusBanner';
import { StickyActionFooter } from '../ui/StickyActionFooter';
import { PrintPreviewStage } from './PrintPreviewStage';

export interface PrintWorkspacePanelProps {
  shopId: string;
  order: OperatorOrderDetailDto;
  selectedFileIds: readonly string[];
  nowMs: number;
  mutatingStatus: boolean;
  onClose: () => void;
  onStatusTransition: (status: OrderStatus) => void;
}

/** Operator native PDF & image printing workspace with live preview, settings, and manual confirmation. */
export function PrintWorkspacePanel({
  shopId,
  order,
  selectedFileIds,
  nowMs,
  mutatingStatus,
  onClose,
  onStatusTransition,
}: PrintWorkspacePanelProps) {
  const expired = isOrderExpired(order.expiresAt, nowMs);
  const ws = useOrderPrintWorkspace({ shopId, order, selectedFileIds, orderExpired: expired });
  const actions = getContextualStatusActions(order.status);
  const readyCount = ws.entries.filter((e) => e.status === 'ready').length;
  const primaryLabel = getPrintPrimaryCtaLabel(
    ws.phase,
    ws.classification.allImagesOnly,
    readyCount,
    ws.activeEntry?.file.originalFilename,
  );
  const urgent = !expired && Date.parse(order.expiresAt) - nowMs <= 3600_000;
  const printDisabled =
    expired || ws.phase === 'loading' || ws.phase === 'launching_print' || readyCount === 0;
  return (
    <Panel className="flex flex-col gap-3 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] pb-2.5">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-text-secondary)]">
            <span className="font-semibold text-[var(--color-text-primary)]">
              {order.orderNumber} · {order.customerName}
            </span>
            <StatusBadge tone={fmt.ORDER_STATUS_BADGE_TONE[order.status]}>
              {fmt.ORDER_STATUS_INFO[order.status].label}
            </StatusBadge>
          </div>
          <h2 className="mt-0.5 text-base font-semibold text-[var(--color-text-primary)] sm:text-lg">
            Print Preview
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge
            tone={expired ? 'danger' : urgent ? 'warning' : 'neutral'}
            className="tabular-nums"
          >
            {expired ? 'Expired' : fmt.formatRemainingCountdown(order.expiresAt, nowMs)}
          </StatusBadge>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Back to order
          </Button>
        </div>
      </div>
      <div
        className={`rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] px-3 py-2 text-xs ${order.printInstructions ? 'border-l-2 border-l-[var(--color-accent)]' : ''}`}
      >
        <p className="text-[var(--color-text-primary)]">
          <span className="font-medium text-[var(--color-text-secondary)]">Instructions: </span>
          {order.printInstructions || 'No special instructions provided.'}
        </p>
        <p className="mt-1 text-[var(--color-text-secondary)]">
          Choose paper size, copies, color, and duplex in your browser&apos;s print dialog.
        </p>
      </div>
      {!ws.classification.allImagesOnly && ws.entries.length > 1 && (
        <StatusBanner
          tone="info"
          message="Multiple PDFs or mixed files print one active tab at a time so original PDF quality stays intact."
        />
      )}
      {expired && (
        <StatusBanner
          tone="error"
          message="Order expired. Temporary files were cleared and printing is disabled."
        />
      )}
      {ws.actionMessage && (
        <StatusBanner tone={ws.phase === 'error' ? 'error' : 'info'} message={ws.actionMessage} />
      )}
      <PrintPreviewStage
        entries={ws.entries}
        activeIndex={ws.activeIndex}
        activeEntry={ws.activeEntry}
        pdfIframeRef={ws.pdfIframeRef}
        onSelectIndex={ws.setActiveIndex}
        onRetryLoad={ws.retryLoad}
        onDecodeFailed={ws.markPreviewDecodeFailed}
      />
      {actions.length > 0 && !expired && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] px-3 py-2">
          <span className="text-xs text-[var(--color-text-secondary)]">
            Confirm outcome manually after physical printing:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {actions.map((act) => (
              <Button
                key={act.toStatus}
                variant="secondary"
                size="sm"
                disabled={mutatingStatus}
                onClick={() => onStatusTransition(act.toStatus)}
              >
                {mutatingStatus ? 'Updating…' : act.label}
              </Button>
            ))}
          </div>
        </div>
      )}
      <StickyActionFooter summary={`${order.orderNumber} · ${ws.entries.length} file(s)`}>
        <Button
          variant="primary"
          disabled={printDisabled}
          onClick={() => void ws.triggerNativePrint()}
          className="w-full sm:w-auto"
        >
          {primaryLabel}
        </Button>
        {ws.phase === 'awaiting_confirmation' && (
          <Button variant="secondary" onClick={ws.markCancelled} className="w-full sm:w-auto">
            Cancel
          </Button>
        )}
      </StickyActionFooter>
    </Panel>
  );
}
