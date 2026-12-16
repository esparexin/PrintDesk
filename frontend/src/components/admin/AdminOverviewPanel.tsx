import {
  canAdminPerform,
  type AdminDashboardSummaryDto,
  type AdminRole,
  type AdminTabKey,
} from '@printdesk/contracts';
import type { AdminPlansSubView } from '../../hooks/useAdminConsole';
import { Button } from '../ui/Button';
import { Panel } from '../ui/Panel';

export interface AdminOverviewPanelProps {
  summary: AdminDashboardSummaryDto | null;
  adminRole?: AdminRole | undefined;
  onNavigateTab: (tab: AdminTabKey) => void;
  onOpenPlans: (subView: AdminPlansSubView) => void;
}

const STAT_CELLS = (summary: AdminDashboardSummaryDto) => [
  { label: 'Owners', value: summary.totalOwners, tone: 'text-[var(--color-text-primary)]' },
  {
    label: 'Shops (Active / Total)',
    value: `${summary.activeShops} / ${summary.totalShops}`,
    tone: 'text-[var(--color-text-primary)]',
  },
  { label: 'Active Staff', value: summary.totalStaff, tone: 'text-[var(--color-text-primary)]' },
  {
    label: 'Published Plans',
    value: summary.publishedPlans,
    tone: 'text-[var(--color-text-primary)]',
  },
  { label: 'Free Trials', value: summary.trialSubscriptions, tone: 'text-[var(--color-accent)]' },
  {
    label: 'Active Subscriptions',
    value: summary.activeSubscriptions,
    tone: 'text-[var(--color-success)]',
  },
  {
    label: 'Expired Subscriptions',
    value: summary.expiredSubscriptions,
    tone: 'text-[var(--color-danger)]',
  },
];

/**
 * Compact Super Admin overview summarizing platform owners, shops, staff, and subscriptions.
 */
export function AdminOverviewPanel({
  summary,
  adminRole,
  onNavigateTab,
  onOpenPlans,
}: AdminOverviewPanelProps) {
  if (!summary) return null;

  return (
    <div className="flex flex-col gap-4">
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
              Platform summary
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Live owner accounts, active shops, operator seats, and subscription status counts.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canAdminPerform(adminRole, 'canManageShops') && (
              <Button variant="secondary" size="sm" onClick={() => onNavigateTab('shops')}>
                Manage shops
              </Button>
            )}
            {canAdminPerform(adminRole, 'canManageUsers') && (
              <Button variant="secondary" size="sm" onClick={() => onNavigateTab('users')}>
                Manage users
              </Button>
            )}
            {canAdminPerform(adminRole, 'canManagePlans') && (
              <Button variant="secondary" size="sm" onClick={() => onOpenPlans('catalog')}>
                Plan catalog
              </Button>
            )}
            {canAdminPerform(adminRole, 'canManageSubscriptions') && (
              <Button variant="secondary" size="sm" onClick={() => onOpenPlans('subscriptions')}>
                Owner subscriptions
              </Button>
            )}
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {STAT_CELLS(summary).map((cell) => (
            <div
              key={cell.label}
              className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-3"
            >
              <dt className="text-xs font-medium text-[var(--color-text-secondary)]">
                {cell.label}
              </dt>
              <dd className={`mt-1 text-2xl font-semibold tabular-nums ${cell.tone}`}>
                {cell.value}
              </dd>
            </div>
          ))}
        </dl>
      </Panel>
    </div>
  );
}
