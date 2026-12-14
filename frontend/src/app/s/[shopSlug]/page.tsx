'use client';

import { useParams } from 'next/navigation';
import { ShopStorefrontHeader } from '../../../components/shop/ShopStorefrontHeader';
import { CustomerUploadForm } from '../../../components/storefront/CustomerUploadForm';
import { AppShell } from '../../../components/ui/AppShell';
import { ErrorStatePanel } from '../../../components/ui/ErrorStatePanel';
import { LoadingState } from '../../../components/ui/LoadingState';
import { Panel } from '../../../components/ui/Panel';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { usePublicShop } from '../../../hooks/usePublicShop';

export default function PublicShopPage() {
  const params = useParams<{ shopSlug: string }>();
  const shopSlug = typeof params.shopSlug === 'string' ? params.shopSlug : '';
  const { shop, loading, error, retry } = usePublicShop(shopSlug);
  const storePaused = Boolean(shop && (!shop.isActive || shop.acceptingOrders === false));

  return (
    <AppShell footerVariant="customer">
      <div className="mx-auto w-full max-w-lg">
        {loading && <LoadingState message="Loading print shop counter..." />}
        {!loading && error && (
          <ErrorStatePanel title="Shop storefront unavailable" message={error} onRetry={retry} />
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
