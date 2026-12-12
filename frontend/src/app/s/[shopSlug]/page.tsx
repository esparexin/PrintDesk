'use client';

import { useParams } from 'next/navigation';
import { CustomerUploadForm } from '../../../components/storefront/CustomerUploadForm';
import { AppShell } from '../../../components/ui/AppShell';
import { ErrorStatePanel } from '../../../components/ui/ErrorStatePanel';
import { LoadingState } from '../../../components/ui/LoadingState';
import { usePublicShop } from '../../../hooks/usePublicShop';

export default function PublicShopPage() {
  const params = useParams<{ shopSlug: string }>();
  const shopSlug = typeof params.shopSlug === 'string' ? params.shopSlug : '';
  const { shop, loading, error, retry } = usePublicShop(shopSlug);

  return (
    <AppShell footerVariant="customer">
      <div className="mx-auto w-full max-w-lg">
        {loading && <LoadingState message="Loading print shop counter..." />}
        {!loading && error && (
          <ErrorStatePanel title="Shop storefront unavailable" message={error} onRetry={retry} />
        )}
        {!loading && shop && <CustomerUploadForm shop={shop} />}
      </div>
    </AppShell>
  );
}
