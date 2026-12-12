'use client';

import { useState } from 'react';
import type { CreateOrderResponse } from '@printdesk/contracts';
import { formatLocalDateTime, ORDER_STATUS_INFO } from '../../lib/orderFormatting';
import { Button, LinkButton } from '../ui/Button';
import { Panel } from '../ui/Panel';
import { StatusBanner } from '../ui/StatusBanner';

export interface OrderConfirmationViewProps {
  shopName: string;
  order: CreateOrderResponse;
  onSendMore: () => void;
}

/**
 * Confirmation view displaying order number, expiry time, and private tracking link after upload.
 */
export function OrderConfirmationView({ shopName, order, onSendMore }: OrderConfirmationViewProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopyLink() {
    if (typeof window === 'undefined' || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${order.trackingPath}`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Panel className="flex flex-col gap-5">
      <StatusBanner tone="success" message={`Print request sent to ${shopName}.`} />

      <div className="flex flex-col gap-1 border-b border-[var(--color-border-subtle)] pb-4">
        <p className="text-xs font-medium uppercase tracking-wider text-[var(--color-text-secondary)]">
          Order number
        </p>
        <h1 className="tabular-nums text-3xl font-bold tracking-tight text-[var(--color-text-primary)]">
          {order.orderNumber}
        </h1>
      </div>

      <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-[var(--color-text-secondary)]">Status</dt>
          <dd className="font-medium text-[var(--color-text-primary)]">
            {ORDER_STATUS_INFO[order.status].label}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--color-text-secondary)]">Files</dt>
          <dd className="tabular-nums font-medium text-[var(--color-text-primary)]">
            {order.filesCount}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--color-text-secondary)]">Files delete after</dt>
          <dd className="font-medium text-[var(--color-text-primary)]">
            {formatLocalDateTime(order.expiresAt)}
          </dd>
        </div>
      </dl>

      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
        <LinkButton href={order.trackingPath} variant="primary" className="w-full sm:w-auto">
          Track My Order
        </LinkButton>
        <Button variant="secondary" onClick={handleCopyLink} className="w-full sm:w-auto">
          {copied ? 'Tracking link copied' : 'Copy tracking link'}
        </Button>
        <Button variant="secondary" onClick={onSendMore} className="w-full sm:w-auto">
          Send more files
        </Button>
      </div>
    </Panel>
  );
}
