'use client';

import dynamic from 'next/dynamic';
import { useEffect } from 'react';
import { useParams } from 'next/navigation';
import { usePublicShop } from '../../hooks/usePublicShop';
import { AppShell } from '../ui/AppShell';
import { ErrorStatePanel } from '../ui/ErrorStatePanel';
import { LoadingState } from '../ui/LoadingState';
import { Panel } from '../ui/Panel';
import { SkeletonCard } from '../ui/Skeleton';
import { StatusBanner } from '../ui/StatusBanner';
import { ShopStorefrontHeader } from '../shop/ShopStorefrontHeader';

const loadUploadForm = () => import('./CustomerUploadForm');
const CustomerUploadForm = dynamic(() => loadUploadForm().then((mod) => mod.CustomerUploadForm), {
  loading: () => <LoadingState message="Loading upload form..." />,
});

/** Client controller for public QR storefront loading, status gating, and lazy upload form hydration. */
export function PublicShopClient() {
  const params = useParams<{ shopSlug: string }>();
  const shopSlug = typeof params.shopSlug === 'string' ? params.shopSlug : '';
  const { shop, loading, error, errorDetail, retry } = usePublicShop(shopSlug);
  const storePaused = Boolean(shop && (!shop.isActive || shop.acceptingOrders === false));

  useEffect(() => {
    if (shopSlug) void loadUploadForm();
  }, [shopSlug]);

  return (
    <AppShell footerVariant="customer">
      <div className="mx-auto w-full max-w-lg">
        {loading && !shop && <SkeletonCard label="Loading print shop counter..." rows={4} />}
        {!loading && error && !shop && (
          <ErrorStatePanel
            title="Shop storefront unavailable"
            message={error}
            error={errorDetail}
            onRetry={retry}
          />
        )}
        {!loading && shop && storePaused && (
          <Panel className="flex flex-col gap-3">
            <h1 className="text-xl font-semibold tracking-tight text-[var(--color-text-primary)]">
              {shop.name}
            </h1>
            <StatusBanner
              tone="info"
              message={
                !shop.isActive
                  ? 'This print shop counter is temporarily paused. Please contact the shop operator.'
                  : 'This print shop is currently not accepting new upload orders. Please contact the shop counter directly.'
              }
            />
          </Panel>
        )}
        {!loading && shop && !storePaused && (
          <>
            <ShopStorefrontHeader shop={shop} />
            <CustomerUploadForm shop={shop} />
          </>
        )}
      </div>
    </AppShell>
  );
}
