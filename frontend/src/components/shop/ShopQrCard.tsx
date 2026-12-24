'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { buildPublicShopPath, buildPublicShopUrl, type ShopDetailDto } from '@printdesk/contracts';
import { getPublicFrontendEnv } from '../../lib/env';
import { downloadShopQrSvgFile, generateShopQrDataUrl, triggerQrDownload } from '../../lib/qr';
import { Button } from '../ui/Button';
import { Panel } from '../ui/Panel';
import { StatusBanner } from '../ui/StatusBanner';

const LazyShopPosterModal = dynamic(
  () => import('./ShopPosterModal').then((mod) => mod.ShopPosterModal),
  { ssr: false },
);

/** Renders an offline-generated shop QR code with PNG, SVG, clipboard, and Telugu poster actions. */
export function ShopQrCard({ shop }: { shop: ShopDetailDto }) {
  const [qrState, setQrState] = useState<{ url: string; dataUrl: string } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [posterMounted, setPosterMounted] = useState(false);
  const [posterOpen, setPosterOpen] = useState(false);

  const origin =
    getPublicFrontendEnv().appUrl ??
    (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000');
  const publicUrl = buildPublicShopUrl(origin, shop.slug);
  const qrDataUrl = qrState?.url === publicUrl ? qrState.dataUrl : null;

  useEffect(() => {
    let cancelled = false;
    void generateShopQrDataUrl(publicUrl)
      .then((dataUrl) => {
        if (!cancelled) {
          setQrState({ url: publicUrl, dataUrl });
          setActionError(null);
        }
      })
      .catch(() => {
        if (!cancelled) setActionError('Unable to generate counter QR code preview.');
      });
    return () => {
      cancelled = true;
    };
  }, [publicUrl]);

  async function handleDownloadSvg() {
    setActionError(null);
    try {
      await downloadShopQrSvgFile(publicUrl, shop.slug);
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
    <Panel className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">Customer QR link</h2>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Print or display this permanent code at your shop counter.
        </p>
      </div>
      {actionError && <StatusBanner tone="error" message={actionError} />}
      <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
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
              href={buildPublicShopPath(shop.slug)}
              className="font-mono text-sm text-[var(--color-accent)] underline break-all"
            >
              {publicUrl}
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              onClick={() => {
                setPosterMounted(true);
                setPosterOpen(true);
              }}
            >
              Customize Telugu Poster
            </Button>
            <Button
              variant="secondary"
              disabled={!qrDataUrl}
              onClick={() => qrDataUrl && triggerQrDownload(qrDataUrl, `${shop.slug}-qr.png`)}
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
      {posterMounted && (
        <LazyShopPosterModal
          open={posterOpen}
          shopId={shop.id}
          shopName={shop.name}
          shopSlug={shop.slug}
          publicUrl={publicUrl}
          onClose={() => setPosterOpen(false)}
        />
      )}
    </Panel>
  );
}
