'use client';

import { useEffect, useState } from 'react';
import type { CreateOrderResponse } from '@printdesk/contracts';
import {
  formatLocalDateTime,
  formatRemainingCountdown,
  ORDER_STATUS_INFO,
} from '../../lib/orderFormatting';
import { Button, LinkButton } from '../ui/Button';
import { Panel } from '../ui/Panel';
import { StatusBanner } from '../ui/StatusBanner';
import { StickyActionFooter } from '../ui/StickyActionFooter';

export interface OrderConfirmationViewProps {
  shopName: string;
  order: CreateOrderResponse;
  onSendMore: () => void;
}

/**
 * Confirmation summary after backend commit showing request ID, expiry countdown, and Track My Request CTA.
 */
export function OrderConfirmationView({ shopName, order, onSendMore }: OrderConfirmationViewProps) {
  const [copied, setCopied] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = globalThis.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => globalThis.clearInterval(timer);
  }, []);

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
      <StatusBanner
        tone="success"
        message={`Files received by ${shopName}. Security check continues in the background — you can track your request now.`}
      />

      <div className="flex flex-col gap-1 border-b border-[var(--color-border-subtle)] pb-4">
        <p className="text-xs font-medium uppercase tracking-wider text-[var(--color-text-secondary)]">
          Request ID
        </p>
        <h1 className="tabular-nums text-3xl font-bold tracking-tight text-[var(--color-text-primary)]">
          {order.orderNumber}
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">{shopName}</p>
      </div>

      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-[var(--color-text-secondary)]">Status</dt>
          <dd className="font-medium text-[var(--color-text-primary)]">
            {ORDER_STATUS_INFO[order.status].label}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--color-text-secondary)]">Files received</dt>
          <dd className="tabular-nums font-medium text-[var(--color-text-primary)]">
            {order.filesCount}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--color-text-secondary)]">Expires at</dt>
          <dd className="font-medium text-[var(--color-text-primary)]">
            {formatLocalDateTime(order.expiresAt)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--color-text-secondary)]">Remaining time</dt>
          <dd className="tabular-nums font-medium text-[var(--color-text-primary)]">
            {formatRemainingCountdown(order.expiresAt, nowMs)}
          </dd>
        </div>
      </dl>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button variant="secondary" onClick={handleCopyLink} className="w-full sm:w-auto">
          {copied ? 'Tracking link copied' : 'Copy private link'}
        </Button>
        <Button variant="secondary" onClick={onSendMore} className="w-full sm:w-auto">
          Send more files
        </Button>
      </div>

      <StickyActionFooter summary={`${order.orderNumber} · ${order.filesCount} file(s)`}>
        <LinkButton href={order.trackingPath} variant="primary" className="w-full sm:w-auto">
          Track My Request
        </LinkButton>
      </StickyActionFooter>
    </Panel>
  );
}
