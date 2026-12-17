'use client';

import Image from 'next/image';
import { BrandAttributionFooter } from '../components/ui/BrandAttributionFooter';
import { ErrorStatePanel } from '../components/ui/ErrorStatePanel';
import { BRANDING_ASSETS, BRANDING_METRICS } from '../lib/branding';
import { SITE_CONFIG } from '../lib/seo/config';
import './globals.css';

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang={SITE_CONFIG.defaultLanguage}>
      <body className="flex min-h-screen flex-col bg-[var(--color-canvas)]">
        <header className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-4 py-3 sm:px-6">
          <div className="mx-auto max-w-6xl">
            <Image
              src={BRANDING_ASSETS.headerSvg}
              alt="PrintDesk"
              width={BRANDING_METRICS.header.width}
              height={BRANDING_METRICS.header.height}
              unoptimized
              className="h-6 w-auto sm:h-7"
            />
          </div>
        </header>
        <main className="mx-auto flex w-full max-w-lg flex-1 items-center px-4 py-10 sm:px-6">
          <ErrorStatePanel
            title="PrintDesk encountered an unexpected error"
            message="Please retry loading the page or return to the homepage."
            error={{ digest: error.digest }}
            onRetry={reset}
          />
        </main>
        <BrandAttributionFooter variant="marketing" />
      </body>
    </html>
  );
}
