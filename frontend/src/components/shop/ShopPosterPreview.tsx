'use client';

import Image from 'next/image';
import { BRANDING_ASSETS, BRANDING_METRICS } from '../../lib/branding';
import {
  POSTER_COPY,
  type PosterPaperSpec,
  type PosterThemeDefinition,
} from '../../lib/poster/posterConfig';
import { POSTER_FONT_FAMILY } from '../../lib/poster/posterFonts';
import type { ShopQrMatrix } from '../../lib/qr';
import { PosterHighlightBlock, PreviewQrSvg } from './ShopPosterArtwork';

export interface ShopPosterPreviewProps {
  shopName: string;
  qrMatrix: ShopQrMatrix | null;
  theme: PosterThemeDefinition;
  paper: PosterPaperSpec;
}

/** Live proportional poster preview mirroring 300 DPI canvas export without PrintDesk branding. */
export function ShopPosterPreview({ shopName, qrMatrix, theme, paper }: ShopPosterPreviewProps) {
  return (
    <div
      aria-label={`Live ${paper.id.toUpperCase()} poster preview in ${theme.label} theme for ${shopName}`}
      className="mx-auto w-full max-w-[330px] overflow-hidden rounded-[var(--radius-md)] border-2 shadow-[var(--shadow-sm)]"
      style={{
        aspectRatio: `${paper.widthMm} / ${paper.heightMm}`,
        containerType: 'inline-size',
        backgroundColor: theme.paperBg,
        borderColor: theme.border,
        color: theme.text,
        fontFamily: POSTER_FONT_FAMILY,
        padding: '3.5cqw',
      }}
    >
      <div className="flex h-full flex-col justify-between">
        <div
          className="rounded-lg border text-center"
          style={{
            backgroundColor: theme.tintBg,
            borderColor: theme.border,
            padding: '2.4cqw 3cqw',
          }}
        >
          <div
            className="mx-auto rounded-full"
            style={{
              backgroundColor: theme.primary,
              width: '16cqw',
              height: '1.1cqw',
              marginBottom: '1.4cqw',
            }}
          />
          <div
            className="font-bold leading-tight break-words"
            style={{ fontSize: '4.9cqw', color: theme.text }}
          >
            {shopName}
          </div>
          <div
            className="font-bold leading-tight"
            style={{ fontSize: '7.6cqw', color: theme.primary, marginTop: '0.9cqw' }}
          >
            {POSTER_COPY.headline}
          </div>
          <div
            className="font-semibold leading-snug"
            style={{ fontSize: '4.2cqw', color: theme.text, marginTop: '0.5cqw' }}
          >
            {POSTER_COPY.subtitle}
          </div>
        </div>

        <div className="flex flex-col items-center justify-center">
          <div
            className="flex items-center justify-center rounded-xl border-2"
            style={{
              width: '51cqw',
              height: '51cqw',
              padding: '1.6cqw',
              borderColor: theme.border,
              backgroundColor: theme.qrLight,
            }}
          >
            <PreviewQrSvg matrix={qrMatrix} theme={theme} />
          </div>
          <div
            className="rounded-full text-center font-bold leading-tight"
            style={{
              backgroundColor: theme.secondary,
              color: theme.qrLight,
              marginTop: '2.2cqw',
              padding: '1.4cqw 4.2cqw',
              fontSize: '3.8cqw',
            }}
          >
            {POSTER_COPY.qrInstruction}
          </div>
        </div>

        <PosterHighlightBlock theme={theme} />

        <div
          className="flex flex-col items-center border-t text-center"
          style={{ borderColor: theme.border, paddingTop: '1.6cqw', gap: '0.7cqw' }}
        >
          <span
            className="font-semibold uppercase tracking-wider leading-none"
            style={{ color: theme.muted, fontSize: '2.5cqw' }}
          >
            {POSTER_COPY.poweredBy}
          </span>
          <Image
            src={BRANDING_ASSETS.palnaduLogoPng}
            alt={BRANDING_METRICS.palnaduLogo.alt}
            width={BRANDING_METRICS.palnaduLogo.width}
            height={BRANDING_METRICS.palnaduLogo.height}
            unoptimized
            className={
              theme.monochrome ? 'w-auto object-contain grayscale' : 'w-auto object-contain'
            }
            style={{ height: '7.2cqw' }}
          />
        </div>
      </div>
    </div>
  );
}
