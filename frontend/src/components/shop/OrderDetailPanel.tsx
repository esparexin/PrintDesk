'use client';

import {
  isAssetReadyForAccess,
  type DownloadAuthorizationActor,
  type OperatorOrderDetailDto,
  type OrderStatus,
  type SavedLayoutDetailDto,
} from '@printdesk/contracts';
import { getContextualStatusActions, isOrderExpired } from '../../lib/operatorOrderState';
import * as fmt from '../../lib/orderFormatting';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { LoadingState } from '../ui/LoadingState';
import { Panel } from '../ui/Panel';
import { StatusBanner } from '../ui/StatusBanner';
import { StickyActionFooter } from '../ui/StickyActionFooter';
import { OrderDetailFileList } from './OrderDetailFileList';
import { OrderDetailMetaSummary } from './OrderDetailMetaSummary';
import { SavedLayoutsSection } from './SavedLayoutsSection';

export interface OrderDetailPanelProps {
  order: OperatorOrderDetailDto | null;
  selectedFileIds: readonly string[];
  loading: boolean;
  mutatingStatus: boolean;
  error: string | null;
  nowMs: number;
  downloadActor?: DownloadAuthorizationActor | undefined;
  getFileStreamUrl: (fileId: string) => string;
  getFileDownloadUrl?: ((fileId: string) => string) | undefined;
  onBackToQueue: () => void;
  onRetryDetail: () => void;
  onToggleFile: (fileId: string) => void;
  onToggleAllFiles: () => void;
  onStatusTransition: (status: OrderStatus) => void;
  onOpenPrint?: (() => void) | undefined;
  onOpenEditor?: ((layout?: SavedLayoutDetailDto) => void) | undefined;
}

/** Operator request inspection panel: instructions, expiry, files, print/edit triggers, and layouts. */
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
      <EmptyState
        description="Select a print request from the queue to inspect files and update pickup status."
        className="hidden lg:flex"
      />
    );
  }

  const expired = isOrderExpired(order.expiresAt, nowMs);
  const actions = getContextualStatusActions(order.status);
  const canPrint = Boolean(props.onOpenPrint && !expired && selectedFileIds.length > 0);
  const cleanImages = order.files.filter(
    (f) => isAssetReadyForAccess(f.scanStatus) && f.mimeType !== 'application/pdf',
  );
  const editableCount = cleanImages.filter((f) => selectedFileIds.includes(f.id)).length;
  const canEdit = Boolean(props.onOpenEditor && !expired && editableCount > 0);

  return (
    <Panel className="flex flex-col gap-3.5 sm:p-5 lg:max-h-[calc(100dvh-6.5rem)] lg:overflow-y-auto">
      <OrderDetailMetaSummary
        order={order}
        expired={expired}
        nowMs={nowMs}
        onBackToQueue={props.onBackToQueue}
      />
      <OrderDetailFileList
        order={order}
        files={order.files}
        selectedFileIds={selectedFileIds}
        expired={expired}
        nowMs={nowMs}
        downloadActor={props.downloadActor}
        getFileStreamUrl={props.getFileStreamUrl}
        getFileDownloadUrl={props.getFileDownloadUrl}
        onToggleFile={props.onToggleFile}
        onToggleAllFiles={props.onToggleAllFiles}
      />
      {props.onOpenEditor && (
        <SavedLayoutsSection
          key={order.id}
          shopId={order.shopId}
          orderId={order.id}
          hasCleanImages={cleanImages.length > 0}
          expired={expired}
          onEditLayout={(detail) => props.onOpenEditor?.(detail)}
        />
      )}
      {actions.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] px-3 py-2">
          <span className="text-xs font-medium text-[var(--color-text-secondary)]">
            Update pickup status
          </span>
          <div className="flex flex-wrap gap-1.5">
            {actions.map((act) => (
              <Button
                key={act.toStatus}
                variant={!canPrint && act.isPrimary ? 'primary' : 'secondary'}
                size="sm"
                disabled={mutatingStatus}
                onClick={() => props.onStatusTransition(act.toStatus)}
              >
                {mutatingStatus ? 'Updating…' : act.label}
              </Button>
            ))}
          </div>
        </div>
      )}
      {(canPrint || canEdit) && (
        <StickyActionFooter
          summary={`${order.orderNumber} · ${fmt.ORDER_STATUS_INFO[order.status].label}`}
        >
          {canPrint && (
            <Button variant="primary" onClick={props.onOpenPrint} className="w-full sm:w-auto">
              Print Selected ({selectedFileIds.length})
            </Button>
          )}
          {canEdit && (
            <Button
              variant="secondary"
              onClick={() => props.onOpenEditor?.()}
              className="w-full sm:w-auto"
            >
              Edit Selected ({editableCount})
            </Button>
          )}
        </StickyActionFooter>
      )}
    </Panel>
  );
}
