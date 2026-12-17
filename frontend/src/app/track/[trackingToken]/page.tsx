'use client';

import { useParams } from 'next/navigation';
import { OrderTrackingView } from '../../../components/storefront/OrderTrackingView';
import { AppShell } from '../../../components/ui/AppShell';
import { ErrorStatePanel } from '../../../components/ui/ErrorStatePanel';
import { LoadingState } from '../../../components/ui/LoadingState';
import { useOrderTracking } from '../../../hooks/useOrderTracking';

export default function CustomerOrderTrackingPage() {
  const params = useParams<{ trackingToken: string }>();
  const trackingToken = typeof params.trackingToken === 'string' ? params.trackingToken : '';
  const {
    order,
    loading,
    refreshing,
    error,
    errorDetail,
    nowMs,
    refresh,
    consentBusy,
    consentError,
    updateConsent,
    deleteBusy,
    deleteError,
    deleteFiles,
  } = useOrderTracking(trackingToken);

  return (
    <AppShell footerVariant="customer">
      <div className="mx-auto w-full max-w-lg">
        {loading && <LoadingState message="Loading your print order status..." />}
        {!loading && error && (
          <ErrorStatePanel
            title="Order tracking unavailable"
            message={error}
            error={errorDetail}
            onRetry={refresh}
          />
        )}
        {!loading && order && (
          <OrderTrackingView
            order={order}
            nowMs={nowMs}
            refreshing={refreshing}
            consentBusy={consentBusy}
            consentError={consentError}
            deleteBusy={deleteBusy}
            deleteError={deleteError}
            onRefresh={refresh}
            onToggleDownloadConsent={(next) => void updateConsent(next)}
            onDeleteFilesNow={deleteFiles}
          />
        )}
      </div>
    </AppShell>
  );
}
