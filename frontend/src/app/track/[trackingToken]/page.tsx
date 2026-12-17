'use client';

import { useParams } from 'next/navigation';
import { OrderTrackingView } from '../../../components/storefront/OrderTrackingView';
import { AppShell } from '../../../components/ui/AppShell';
import { Button } from '../../../components/ui/Button';
import { ErrorStatePanel } from '../../../components/ui/ErrorStatePanel';
import { SkeletonCard } from '../../../components/ui/Skeleton';
import { StatusBanner } from '../../../components/ui/StatusBanner';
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
        {loading && !order && <SkeletonCard label="Loading your print order status..." rows={4} />}
        {!loading && error && !order && (
          <ErrorStatePanel
            title="Order tracking unavailable"
            message={error}
            error={errorDetail}
            onRetry={refresh}
          />
        )}
        {order && (
          <div className="flex flex-col gap-3">
            {error && (
              <StatusBanner
                tone="error"
                message={error}
                action={
                  <Button size="sm" variant="secondary" onClick={refresh}>
                    Try again
                  </Button>
                }
              />
            )}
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
          </div>
        )}
      </div>
    </AppShell>
  );
}
