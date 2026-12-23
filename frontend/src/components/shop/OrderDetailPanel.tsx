'use client';

import type { Ref } from 'react';
import type {
  OperatorOrderDetailDto,
  OrderStatus,
  SavedLayoutDetailDto,
} from '@printdesk/contracts';
import { resolveOrderEditSummary } from '../../lib/operatorDetailState';
import * as fmt from '../../lib/orderFormatting';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { LoadingState } from '../ui/LoadingState';
import { Panel } from '../ui/Panel';
import { StatusBanner } from '../ui/StatusBanner';
import { StickyActionFooter } from '../ui/StickyActionFooter';
import { OrderDetailFileList, type OrderDetailFileListProps } from './OrderDetailFileList';
import { OrderDetailMetaSummary } from './OrderDetailMetaSummary';
import { OrderDetailStatusActions } from './OrderDetailStatusActions';
import { SavedLayoutsSection } from './SavedLayoutsSection';

export interface OrderDetailPanelProps extends Omit<
  OrderDetailFileListProps,
  'order' | 'files' | 'expired' | 'nowMs'
> {
  order: OperatorOrderDetailDto | null;
  loading: boolean;
  mutatingStatus: boolean;
  printing?: boolean | undefined;
  printError?: string | null | undefined;
  error: string | null;
  nowMs: number;
  panelRef?: Ref<HTMLElement> | undefined;
  onBackToQueue: () => void;
  onRetryDetail: () => void;
  onStatusTransition: (status: OrderStatus) => void;
  onOpenPrint?: (() => void) | undefined;
  onOpenEditor?: ((layout?: SavedLayoutDetailDto) => void) | undefined;
}

/** Operator request inspection panel: instructions, expiry, files, print/edit triggers, and layouts. */
export function OrderDetailPanel(props: OrderDetailPanelProps) {
  const { order, selectedFileIds, nowMs, onBackToQueue } = props;
  if (props.loading) return <LoadingState message="Loading request details…" />;
  if (props.error) {
    return (
      <Panel className="flex flex-col gap-3">
        <StatusBanner tone="error" message={props.error} />
        <div className="flex gap-2">
          <Button variant="secondary" onClick={props.onRetryDetail}>
            Try again
          </Button>
          <Button variant="secondary" onClick={onBackToQueue} className="lg:hidden">
            Back
          </Button>
        </div>
      </Panel>
    );
  }
  if (!order) {
    return (
      <EmptyState
        description="Select a print request from the queue to inspect files and update pickup status."
        className="hidden lg:flex"
      />
    );
  }

  const summary = resolveOrderEditSummary(order, selectedFileIds, props.downloadActor, nowMs);
  const canPrint = Boolean(props.onOpenPrint && !summary.expired && selectedFileIds.length > 0);
  const canEdit = Boolean(
    props.onOpenEditor && !summary.expired && summary.editableSelectedCount > 0,
  );
  const footerSummary = `${order.orderNumber} · ${fmt.ORDER_STATUS_INFO[order.status].label}`;

  return (
    <Panel
      panelRef={props.panelRef}
      className="flex flex-col gap-3.5 sm:p-5 lg:max-h-[calc(100dvh-6.5rem)] lg:overflow-y-auto lg:overscroll-contain"
    >
      <OrderDetailMetaSummary
        order={order}
        expired={summary.expired}
        nowMs={nowMs}
        onBackToQueue={onBackToQueue}
      />
      <OrderDetailFileList
        order={order}
        files={order.files}
        selectedFileIds={selectedFileIds}
        expired={summary.expired}
        nowMs={nowMs}
        downloadActor={props.downloadActor}
        printingFileId={props.printingFileId}
        getFileStreamUrl={props.getFileStreamUrl}
        getFileDownloadUrl={props.getFileDownloadUrl}
        onEditFile={props.onEditFile}
        onPrintFile={props.onPrintFile}
        onOpenFile={props.onOpenFile}
        onToggleFile={props.onToggleFile}
        onToggleAllFiles={props.onToggleAllFiles}
      />
      {props.onOpenEditor && (
        <SavedLayoutsSection
          key={order.id}
          shopId={order.shopId}
          orderId={order.id}
          hasCleanImages={summary.hasEditableImages}
          expired={summary.expired}
          onEditLayout={(detail) => props.onOpenEditor?.(detail)}
        />
      )}
      <OrderDetailStatusActions
        status={order.status}
        hasPrimaryPrintCta={canPrint}
        mutatingStatus={props.mutatingStatus}
        onStatusTransition={props.onStatusTransition}
      />
      {props.printError && <StatusBanner tone="error" message={props.printError} />}
      {(canPrint || canEdit) && (
        <StickyActionFooter summary={footerSummary} desktopSticky>
          {canPrint && (
            <Button
              variant="primary"
              disabled={props.printing}
              onClick={props.onOpenPrint}
              className="w-full sm:w-auto"
            >
              {props.printing ? 'Preparing print…' : `Print Selected (${selectedFileIds.length})`}
            </Button>
          )}
          {canEdit && (
            <Button
              variant="secondary"
              onClick={() => props.onOpenEditor?.()}
              className="w-full sm:w-auto"
            >
              Edit Selected ({summary.editableSelectedCount})
            </Button>
          )}
        </StickyActionFooter>
      )}
    </Panel>
  );
}
