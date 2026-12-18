'use client';

import type { ReactNode } from 'react';
import { SkeletonList } from '../ui/Skeleton';
import { StatusBanner } from '../ui/StatusBanner';
import { AdminTableCard, type AdminTableCardProps } from './AdminTableCard';

export interface AdminDirectoryVmState {
  error: string | null;
  loadError: string | null;
  notice: string | null;
  loading: boolean;
}

export interface AdminDirectoryShellProps<T> {
  vm: AdminDirectoryVmState;
  ready: boolean;
  loadingLabel: string;
  table: AdminTableCardProps<T>;
  children?: ReactNode;
}

/** Shared /admin directory container handling alerts, initial skeleton, table card, and modals. */
export function AdminDirectoryShell<T>({
  vm,
  ready,
  loadingLabel,
  table,
  children,
}: AdminDirectoryShellProps<T>) {
  const bannerError = vm.error ?? vm.loadError;

  return (
    <div className="flex flex-col gap-4">
      {bannerError && <StatusBanner tone="error" message={bannerError} />}
      {vm.notice && !bannerError && <StatusBanner tone="success" message={vm.notice} />}
      {vm.loading && !ready ? (
        <SkeletonList label={loadingLabel} rows={4} />
      ) : (
        <AdminTableCard {...table} />
      )}
      {children}
    </div>
  );
}
