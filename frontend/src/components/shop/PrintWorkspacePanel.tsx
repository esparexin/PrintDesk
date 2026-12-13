'use client';

import type { OperatorOrderDetailDto, OrderStatus } from '@printdesk/contracts';
import { useOrderPrintWorkspace } from '../../hooks/useOrderPrintWorkspace';
import { getContextualStatusActions, isOrderExpired } from '../../lib/operatorOrderState';
import {
  ORDER_STATUS_BADGE_TONE,
  ORDER_STATUS_INFO,
  formatRemainingCountdown,
} from '../../lib/orderFormatting';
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
export function PrintWorkspacePanel(props: PrintWorkspacePanelProps) {
  const { shopId, order, selectedFileIds, nowMs, mutatingStatus, onClose, onStatusTransition } =
    props;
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

  return (
    <Panel className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-text-secondary)]">
            <span className="font-medium text-[var(--color-text-primary)]">
              {order.orderNumber} · {order.customerName}
            </span>
            <StatusBadge tone={ORDER_STATUS_BADGE_TONE[order.status]}>
              {ORDER_STATUS_INFO[order.status].label}
            </StatusBadge>
          </div>
          <h2 className="mt-0.5 text-lg font-semibold text-[var(--color-text-primary)]">
            Print Preview
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`text-xs font-medium tabular-nums ${expired ? 'text-[var(--color-danger)]' : 'text-[var(--color-text-secondary)]'}`}
          >
            {expired ? 'Expired' : formatRemainingCountdown(order.expiresAt, nowMs)}
          </span>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Back to order
          </Button>
        </div>
      </div>

      <div className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] px-3 py-2 text-xs text-[var(--color-text-primary)]">
        <p>
          <strong className="font-medium text-[var(--color-text-secondary)]">
            Customer print instructions:{' '}
          </strong>
          {order.printInstructions || 'No special instructions provided.'}
        </p>
        <p className="mt-1 text-[var(--color-text-secondary)]">
          Select printer, copies, paper size, color, orientation, and duplex directly in your
          browser&apos;s native print dialog.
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
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] px-3 py-2.5">
          <span className="text-xs text-[var(--color-text-secondary)]">
            Confirm outcome manually after physical printing:
          </span>
          <div className="flex flex-wrap gap-2">
            {actions.map((act) => (
              <Button
                key={act.toStatus}
                variant="secondary"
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
          disabled={
            expired || ws.phase === 'loading' || ws.phase === 'launching_print' || readyCount === 0
          }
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
