'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { buildPublicShopPath, buildPublicShopUrl, type ShopDetailDto } from '@printdesk/contracts';
import { getPublicFrontendEnv } from '../../lib/env';
import { generateShopQrDataUrl, generateShopQrSvg } from '../../lib/qr';
import { Button } from '../ui/Button';
import { Panel } from '../ui/Panel';
import { StatusBanner } from '../ui/StatusBanner';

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
 * Renders an offline-generated shop QR code with reliable PNG, SVG, and clipboard actions.
 */
export function ShopQrCard({ shop }: ShopQrCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const configuredOrigin = getPublicFrontendEnv().appUrl;
  const runtimeOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const publicUrl = buildPublicShopUrl(configuredOrigin ?? runtimeOrigin, shop.slug);
  const publicPath = buildPublicShopPath(shop.slug);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const dataUrl = await generateShopQrDataUrl(publicUrl);
        if (!cancelled) {
          setQrDataUrl(dataUrl);
          setActionError(null);
        }
      } catch {
        if (!cancelled) {
          setActionError('Unable to generate counter QR code preview.');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [publicUrl]);

  async function handleDownloadSvg() {
    setActionError(null);
    try {
      const svg = await generateShopQrSvg(publicUrl);
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      const objectUrl = URL.createObjectURL(blob);
      triggerDownload(objectUrl, `${shop.slug}-qr.svg`);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      setActionError('Unable to prepare SVG download.');
    }
  }

  async function handleCopyLink() {
    setActionError(null);
    if (typeof navigator === 'undefined' || !navigator.clipboard) {
      setActionError('Clipboard copy is unavailable in this browser.');
      return;
    }
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setActionError('Unable to copy link. Select and copy the URL manually.');
    }
  }

  return (
    <Panel>
      <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">Customer QR link</h2>
      <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
        Print or display this permanent code at your shop counter.
      </p>

      {actionError && (
        <div className="mt-3">
          <StatusBanner tone="error" message={actionError} />
        </div>
      )}

      <div className="mt-4 flex flex-col items-start gap-5 sm:flex-row sm:items-center">
        <div className="flex h-44 w-44 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-qr-canvas)] p-2">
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
            <div className="text-xs text-[var(--color-text-secondary)]">Public storefront URL</div>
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
    </Panel>
  );
}
