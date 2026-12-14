'use client';

import type { AdminBillingConfigDto } from '@printdesk/contracts';
import { Panel } from '../ui/Panel';
import { StatusBadge } from '../ui/StatusBadge';

export interface AdminPaymentConfigCardProps {
  config: AdminBillingConfigDto | null;
}

/** Read-only Super Admin status summary for Razorpay server configuration, webhooks, and offline billing. */
export function AdminPaymentConfigCard({ config }: AdminPaymentConfigCardProps) {
  if (!config) return null;

  const checkoutTone = config.razorpayCheckoutConfigured ? 'success' : 'neutral';
  const checkoutLabel = !config.razorpayCheckoutConfigured
    ? 'Not configured'
    : config.razorpayMode === 'live'
      ? 'Configured (Live mode)'
      : 'Configured (Test mode)';

  return (
    <Panel>
      <div className="flex flex-col gap-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
            Payment Gateway & Verification Status
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Razorpay secrets are managed exclusively via backend server environment variables.
          </p>
        </div>

        <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-[var(--color-text-secondary)]">
              Razorpay Online Checkout
            </dt>
            <dd>
              <StatusBadge tone={checkoutTone}>{checkoutLabel}</StatusBadge>
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-[var(--color-text-secondary)]">
              Razorpay Webhook Signature
            </dt>
            <dd>
              <StatusBadge tone={config.razorpayWebhookConfigured ? 'success' : 'neutral'}>
                {config.razorpayWebhookConfigured ? 'Configured' : 'Not configured'}
              </StatusBadge>
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-[var(--color-text-secondary)]">
              Webhook Endpoint Path
            </dt>
            <dd className="font-mono text-xs text-[var(--color-text-primary)]">
              POST {config.webhookPath}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-[var(--color-text-secondary)]">
              Manual Offline Payments
            </dt>
            <dd>
              <StatusBadge tone="success">Enabled (Admin approval)</StatusBadge>
            </dd>
          </div>
        </dl>

        <p className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-3 text-xs text-[var(--color-text-secondary)]">
          To enable or rotate Razorpay credentials, set <code>RAZORPAY_KEY_ID</code>,{' '}
          <code>RAZORPAY_KEY_SECRET</code>, and <code>RAZORPAY_WEBHOOK_SECRET</code> on the backend
          server environment and restart the service.
        </p>
      </div>
    </Panel>
  );
}
