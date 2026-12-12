'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { buildPublicShopPath, buildPublicShopUrl, type ShopDetailDto } from '@printdesk/contracts';
import { getPublicFrontendEnv } from '../../lib/env';
import { generateShopQrDataUrl, generateShopQrSvg } from '../../lib/qr';
import { Button } from '../ui/Button';

export interface ShopQrCardProps {
  shop: ShopDetailDto;
}

function triggerDownload(href: string, filename: string): void {
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = filename;
  anchor.click();
}

/**
 * Renders an offline-generated shop QR code with PNG and SVG download actions.
 */
export function ShopQrCard({ shop }: ShopQrCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const configuredOrigin = getPublicFrontendEnv().appUrl;
  const runtimeOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const publicUrl = buildPublicShopUrl(configuredOrigin ?? runtimeOrigin, shop.slug);
  const publicPath = buildPublicShopPath(shop.slug);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const dataUrl = await generateShopQrDataUrl(publicUrl);
      if (!cancelled) {
        setQrDataUrl(dataUrl);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [publicUrl]);

  async function handleDownloadSvg() {
    const svg = await generateShopQrSvg(publicUrl);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    triggerDownload(objectUrl, `${shop.slug}-qr.svg`);
    URL.revokeObjectURL(objectUrl);
  }

  async function handleCopyLink() {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <section className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-6">
      <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">Customer QR link</h2>
      <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
        Print or display this permanent code at your shop counter.
      </p>

      <div className="mt-4 flex flex-col items-start gap-5 sm:flex-row sm:items-center">
        <div className="flex h-44 w-44 items-center justify-center rounded-md border border-[var(--color-border-subtle)] bg-white p-2">
          {qrDataUrl ? (
            <Image
              src={qrDataUrl}
              alt={`Storefront QR code for ${shop.name}`}
              width={160}
              height={160}
              unoptimized
              className="h-full w-full"
            />
          ) : (
            <span className="text-xs text-[var(--color-text-secondary)]">Generating QR...</span>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <div className="text-sm">
            <div className="text-xs text-[var(--color-text-secondary)]">Public route</div>
            <Link
              href={publicPath}
              className="font-mono text-sm text-[var(--color-accent)] underline break-all"
            >
              {publicUrl}
            </Link>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              disabled={!qrDataUrl}
              onClick={() => {
                if (qrDataUrl) triggerDownload(qrDataUrl, `${shop.slug}-qr.png`);
              }}
            >
              Download PNG
            </Button>
            <Button variant="secondary" onClick={() => void handleDownloadSvg()}>
              Download SVG
            </Button>
            <Button variant="secondary" onClick={() => void handleCopyLink()}>
              {copied ? 'Copied' : 'Copy link'}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
