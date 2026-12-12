'use client';

import { useParams } from 'next/navigation';
import { AppShell } from '../../../components/ui/AppShell';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { usePublicShop } from '../../../hooks/usePublicShop';

export default function PublicShopPage() {
  const params = useParams<{ shopSlug: string }>();
  const shopSlug = typeof params.shopSlug === 'string' ? params.shopSlug : '';
  const { shop, loading, error } = usePublicShop(shopSlug);

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-6">
        {loading && (
          <p className="text-sm text-[var(--color-text-secondary)]">Loading shop details...</p>
        )}
        {!loading && error && <StatusBanner tone="error" message={error} />}
        {!loading && shop && (
          <div className="flex flex-col gap-3">
            <h1 className="text-xl font-semibold tracking-tight text-[var(--color-text-primary)]">
              {shop.name}
            </h1>
            <p className="font-mono text-xs text-[var(--color-text-secondary)]">/s/{shop.slug}</p>
            {shop.isActive ? (
              <StatusBanner
                tone="success"
                message="Verified PrintDesk shop counter. Customer document uploads open in the next release."
              />
            ) : (
              <StatusBanner
                tone="info"
                message="This storefront is currently paused by the shop owner."
              />
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
