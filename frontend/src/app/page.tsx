import Image from 'next/image';
import { AppShell } from '../components/ui/AppShell';
import { LinkButton } from '../components/ui/Button';
import { Panel } from '../components/ui/Panel';
import { BRANDING_ASSETS, BRANDING_METRICS } from '../lib/branding';

export default function HomePage() {
  return (
    <AppShell brandVariant="mark">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <Panel className="p-6 sm:p-8">
          <Image
            src={BRANDING_ASSETS.logoSvg}
            alt={BRANDING_METRICS.logo.alt}
            width={BRANDING_METRICS.logo.width}
            height={BRANDING_METRICS.logo.height}
            unoptimized
            priority
            className="h-12 w-auto sm:h-14"
          />
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-[var(--color-text-primary)] sm:text-3xl">
            Browser-based printing workflow for local print shops
          </h1>
          <p className="mt-3 max-w-xl text-sm text-[var(--color-text-secondary)] sm:text-base">
            Set up your permanent counter QR link, manage shop staff roles, and prepare your
            storefront for direct browser print operations.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <LinkButton href="/login" variant="primary">
              Operator sign in
            </LinkButton>
            <LinkButton href="/dashboard" variant="secondary">
              Open dashboard
            </LinkButton>
          </div>
        </Panel>

        <Panel as="div" className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Shop operators
            </h2>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              Sign in with email OTP, configure shop access, and download PNG or SVG counter QR
              posters.
            </p>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Customer storefronts
            </h2>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              Permanent <code className="font-mono text-xs">/s/shop-slug</code> links identify
              verified shops cleanly on mobile without requiring customer logins.
            </p>
          </div>
        </Panel>
      </div>
    </AppShell>
  );
}
