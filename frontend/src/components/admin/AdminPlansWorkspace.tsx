'use client';

import type {
  OwnerSubscriptionDto,
  PaginationMeta,
  SubscriptionPlanDto,
} from '@printdesk/contracts';
import type { AdminPlansSubView } from '../../hooks/useAdminConsole';
import type { useAdminMutations } from '../../hooks/useAdminPlanMutations';
import { TabList } from '../ui/TabList';
import { AdminPlansPanel } from './AdminPlansPanel';
import { AdminSubscriptionsPanel } from './AdminSubscriptionsPanel';

export interface AdminPlansWorkspaceProps {
  subView: AdminPlansSubView;
  onChangeSubView: (view: AdminPlansSubView) => void;
  plans: readonly SubscriptionPlanDto[];
  subscriptions: readonly OwnerSubscriptionDto[];
  subsPagination: PaginationMeta | null;
  subsSearch: string;
  mutations: ReturnType<typeof useAdminMutations>;
  onSubsSearchChange: (value: string) => void;
  onSubsPageChange: (page: number) => void;
}

const SUBVIEW_HELP: Record<AdminPlansSubView, string> = {
  catalog: 'Pricing templates you offer: monthly/yearly INR prices and shop/staff limits.',
  subscriptions:
    'Live owner trials, renewals & limits: inspect active periods or apply owner overrides.',
};

/** Unified Super Admin Plans tab grouping plan pricing templates and owner subscriptions. */
export function AdminPlansWorkspace({
  subView,
  onChangeSubView,
  plans,
  subscriptions,
  subsPagination,
  subsSearch,
  mutations,
  onSubsSearchChange,
  onSubsPageChange,
}: AdminPlansWorkspaceProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TabList
          label="Plans and subscriptions sections"
          variant="solid"
          size="sm"
          value={subView}
          onChange={onChangeSubView}
          items={[
            { value: 'catalog', label: 'Plan Catalog' },
            { value: 'subscriptions', label: 'Owner Subscriptions' },
          ]}
        />
        <p className="text-xs text-[var(--color-text-secondary)]">{SUBVIEW_HELP[subView]}</p>
      </div>

      {subView === 'catalog' ? (
        <AdminPlansPanel
          plans={plans}
          busy={mutations.busy}
          error={mutations.error}
          onClearError={() => mutations.setError(null)}
          onCreatePlan={mutations.createPlan}
          onUpdatePlan={mutations.updatePlan}
          onPublishPlan={mutations.publishPlan}
          onArchivePlan={mutations.archivePlan}
        />
      ) : (
        <AdminSubscriptionsPanel
          subscriptions={subscriptions}
          plans={plans}
          pagination={subsPagination}
          search={subsSearch}
          busy={mutations.busy}
          onSearchChange={onSubsSearchChange}
          onPageChange={onSubsPageChange}
          onUpdateSubscription={mutations.updateOwnerSubscription}
        />
      )}
    </div>
  );
}
