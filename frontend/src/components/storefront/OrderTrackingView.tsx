'use client';

import { ORDER_STATUSES, type PublicOrderTrackingDto } from '@printdesk/contracts';
import {
  FILE_SCAN_LABELS,
  ORDER_STATUS_INFO,
  describeTrackingStatusBanner,
  formatLocalDateTime,
  formatRemainingCountdown,
  getTrackingFileToneClass,
  getTrackingStepClassName,
} from '../../lib/orderFormatting';
import { Button, LinkButton } from '../ui/Button';
import { FileMetaSummary } from '../ui/FileMetaSummary';
import { Panel } from '../ui/Panel';
import { StatusBanner } from '../ui/StatusBanner';
import { DownloadConsentControl } from './DownloadConsentControl';
import { TrackingDeleteFilesAction } from './TrackingDeleteFilesAction';

export interface OrderTrackingViewProps {
  order: PublicOrderTrackingDto;
  nowMs: number;
  refreshing: boolean;
  consentBusy?: boolean;
  consentError?: string | null;
  deleteBusy?: boolean;
  deleteError?: string | null;
  onRefresh: () => void;
  onToggleDownloadConsent?: (nextAuthorized: boolean) => void;
  onDeleteFilesNow?: () => Promise<boolean> | void;
}

/**
 * Private customer order tracking view displaying pickup progress, file states, and expiry countdown.
 */
export function OrderTrackingView(props: OrderTrackingViewProps) {
  const { order, nowMs, refreshing, consentBusy = false, consentError = null } = props;
  const { deleteBusy = false, deleteError = null, onRefresh, onToggleDownloadConsent } = props;
  const { onDeleteFilesNow } = props;
  const statusInfo = ORDER_STATUS_INFO[order.status];
  const currentStepIdx = ORDER_STATUSES.indexOf(order.status);
  const countdown = formatRemainingCountdown(order.expiresAt, nowMs);
  const isExpired = countdown === 'Expired';
  const hasPendingScan = order.files.some((file) => file.scanStatus === 'PENDING_SCAN');

  return (
    <Panel className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-border-subtle)] pb-4">
        <div>
          <p className="text-xs font-medium text-[var(--color-text-secondary)]">{order.shopName}</p>
          <h1 className="tabular-nums text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
            Order {order.orderNumber}
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">{statusInfo.summary}</p>
        </div>
        <Button variant="secondary" disabled={refreshing} onClick={onRefresh}>
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </Button>
      </div>

      <nav aria-label="Order pickup progress">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {ORDER_STATUSES.map((step, index) => {
            const done = index < currentStepIdx;
            const current = index === currentStepIdx;
            return (
              <li
                key={step}
                aria-current={current ? 'step' : undefined}
                className={`rounded-[var(--radius-md)] border px-3 py-2 text-xs ${getTrackingStepClassName(done, current)}`}
              >
                {ORDER_STATUS_INFO[step].label}
              </li>
            );
          })}
        </ol>
      </nav>

      <StatusBanner
        tone={isExpired ? 'info' : 'success'}
        message={describeTrackingStatusBanner(
          order.expiresAt,
          countdown,
          isExpired,
          hasPendingScan,
        )}
      />

      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-xs text-[var(--color-text-secondary)]">Submitted</dt>
          <dd className="font-medium text-[var(--color-text-primary)]">
            {formatLocalDateTime(order.submittedAt)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--color-text-secondary)]">Files included</dt>
          <dd className="tabular-nums font-medium text-[var(--color-text-primary)]">
            {order.filesCount}
          </dd>
        </div>
      </dl>

      {order.files.length > 0 && (
        <ul className="divide-y divide-[var(--color-border-subtle)] rounded-[var(--radius-md)] border border-[var(--color-border-subtle)]">
          {order.files.map((file) => (
            <li
              key={file.id}
              className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm"
            >
              <FileMetaSummary
                filename={file.originalFilename}
                sizeBytes={file.sizeBytes}
                statusLabel={FILE_SCAN_LABELS[file.scanStatus]}
                statusToneClassName={getTrackingFileToneClass(file.scanStatus)}
              />
            </li>
          ))}
        </ul>
      )}

      {onToggleDownloadConsent && (
        <DownloadConsentControl
          mode="tracking"
          authorized={order.downloadAuthorized}
          updatedAt={order.downloadConsentUpdatedAt}
          expired={isExpired}
          disabled={consentBusy}
          errorMessage={consentError}
          onChange={onToggleDownloadConsent}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <LinkButton href={`/s/${encodeURIComponent(order.shopSlug)}`} variant="secondary">
          Send another request
        </LinkButton>
        {!isExpired && onDeleteFilesNow && (
          <TrackingDeleteFilesAction
            busy={deleteBusy}
            errorMessage={deleteError}
            onDeleteFiles={onDeleteFilesNow}
          />
        )}
      </div>
    </Panel>
  );
}
