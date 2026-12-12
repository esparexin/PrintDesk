'use client';

import { useParams } from 'next/navigation';
import { AppShell } from '../../../components/ui/AppShell';
import { Button, LinkButton } from '../../../components/ui/Button';
import { LoadingState } from '../../../components/ui/LoadingState';
import { Panel } from '../../../components/ui/Panel';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { usePublicShop } from '../../../hooks/usePublicShop';

export default function PublicShopPage() {
  const params = useParams<{ shopSlug: string }>();
  const shopSlug = typeof params.shopSlug === 'string' ? params.shopSlug : '';
  const { shop, loading, error, retry } = usePublicShop(shopSlug);

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md">
        {loading && <LoadingState message="Loading shop counter..." />}

        {!loading && error && (
          <Panel className="flex flex-col gap-4">
            <h1 className="text-xl font-semibold tracking-tight text-[var(--color-text-primary)]">
              Shop storefront unavailable
            </h1>
            <StatusBanner tone="error" message={error} />
            <div className="flex flex-wrap gap-3">
              <Button variant="primary" onClick={retry}>
                Try again
              </Button>
              <LinkButton href="/" variant="secondary">
                Return home
              </LinkButton>
            </div>
          </Panel>
        )}

        {!loading && shop && (
          <Panel className="flex flex-col gap-3">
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
          </Panel>
        )}
      </div>
    </AppShell>
  );
}
