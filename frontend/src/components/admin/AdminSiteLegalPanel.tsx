'use client';

import { useAdminSiteLegal } from '../../hooks/useSiteLegal';
import { formatDisplayTimestamp } from '../../lib/formatting';
import { LoadingState } from '../ui/LoadingState';
import { Panel } from '../ui/Panel';
import { StatusBadge } from '../ui/StatusBadge';
import { StatusBanner } from '../ui/StatusBanner';
import { AdminSiteLegalForm } from './AdminSiteLegalForm';

/** Super Admin console tab for authoring and publishing public contact and legal pages. */
export function AdminSiteLegalPanel() {
  const vm = useAdminSiteLegal(true);
  const bannerErr = vm.error ?? vm.loadError;

  return (
    <Panel className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
            Support Contact & Legal Pages
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Configure /contact, /privacy, and /terms content directly without code deploys.
          </p>
        </div>
        {vm.settings && (
          <div className="flex items-center gap-2">
            <StatusBadge tone={vm.settings.published ? 'success' : 'neutral'}>
              {vm.settings.published ? 'Published' : 'Draft'}
            </StatusBadge>
            {vm.settings.updatedAt && (
              <span className="text-xs text-[var(--color-text-secondary)]">
                Updated {formatDisplayTimestamp(vm.settings.updatedAt)}
              </span>
            )}
          </div>
        )}
      </div>
      {bannerErr && <StatusBanner tone="error" message={bannerErr} />}
      {vm.notice && !bannerErr && <StatusBanner tone="success" message={vm.notice} />}
      {vm.loading && !vm.settings ? (
        <LoadingState message="Loading site & legal configuration..." />
      ) : vm.settings ? (
        <AdminSiteLegalForm
          key={vm.settings.updatedAt ?? 'initial'}
          initial={vm.settings}
          busy={vm.busy}
          serverFieldErrors={vm.fieldErrors}
          onClearFieldError={vm.clearFieldError}
          onSave={vm.saveSettings}
        />
      ) : null}
    </Panel>
  );
}
