'use client';

import {
  POSTER_COPY,
  POSTER_QR_QUIET_ZONE_MODULES,
  POSTER_WHATSAPP_BUBBLE_PATH,
  type PosterThemeDefinition,
} from '../../lib/poster/posterConfig';
import type { ShopQrMatrix } from '../../lib/qr';

export function PreviewQrSvg({
  matrix,
  theme,
}: {
  matrix: ShopQrMatrix | null;
  theme: PosterThemeDefinition;
}) {
  if (!matrix) {
    return (
      <div
        className="flex h-full w-full items-center justify-center text-xs"
        style={{ color: theme.muted }}
      >
        Generating QR…
      </div>
    );
  }
  const total = matrix.size + POSTER_QR_QUIET_ZONE_MODULES * 2;
  const cells: Array<{ x: number; y: number }> = [];
  for (let row = 0; row < matrix.size; row += 1) {
    for (let col = 0; col < matrix.size; col += 1) {
      if (matrix.modules[row * matrix.size + col]) {
        cells.push({
          x: col + POSTER_QR_QUIET_ZONE_MODULES,
          y: row + POSTER_QR_QUIET_ZONE_MODULES,
        });
      }
    }
  }
  return (
    <svg
      viewBox={`0 0 ${total} ${total}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label="Shop upload QR code"
      className="block h-full w-full"
    >
      <rect width={total} height={total} fill={theme.qrLight} />
      {cells.map((c) => (
        <rect key={`${c.x}:${c.y}`} x={c.x} y={c.y} width={1} height={1} fill={theme.qrDark} />
      ))}
    </svg>
  );
}

export function SlashedHighlightIcon({
  kind,
  theme,
  sizeCss,
}: {
  kind: 'whatsapp' | 'phone';
  theme: PosterThemeDefinition;
  sizeCss: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="shrink-0"
      style={{ width: sizeCss, height: sizeCss }}
    >
      {kind === 'whatsapp' ? (
        <path fill={theme.whatsappBubble} d={POSTER_WHATSAPP_BUBBLE_PATH} />
      ) : (
        <>
          <rect
            x="6.5"
            y="2.5"
            width="11"
            height="19"
            rx="2.2"
            fill="none"
            stroke={theme.primary}
            strokeWidth="2"
          />
          <line
            x1="10"
            y1="18"
            x2="14"
            y2="18"
            stroke={theme.primary}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      )}
      <line
        x1="3.5"
        y1="3.5"
        x2="20.5"
        y2="20.5"
        stroke={theme.highlightBg}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <line
        x1="3.5"
        y1="3.5"
        x2="20.5"
        y2="20.5"
        stroke={theme.slashColor}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PosterHighlightBlock({ theme }: { theme: PosterThemeDefinition }) {
  return (
    <div
      className="flex flex-col items-center rounded-lg border-2 text-center"
      style={{
        backgroundColor: theme.highlightBg,
        borderColor: theme.highlightBorder,
        padding: '2.2cqw 2.4cqw',
        gap: '1.3cqw',
      }}
    >
      <div
        aria-label={POSTER_COPY.noWhatsappAria}
        className="inline-flex items-center justify-center font-bold leading-tight"
        style={{ color: theme.secondary, gap: '1.7cqw', fontSize: '5.1cqw' }}
      >
        <SlashedHighlightIcon kind="whatsapp" theme={theme} sizeCss="5.4cqw" />
        <span>{POSTER_COPY.noWhatsappText}</span>
      </div>
      <div
        aria-label={POSTER_COPY.noPhoneAria}
        className="inline-flex items-center justify-center font-bold leading-snug"
        style={{ color: theme.text, gap: '1.4cqw', fontSize: '3.8cqw' }}
      >
        <SlashedHighlightIcon kind="phone" theme={theme} sizeCss="4.6cqw" />
        <span>{POSTER_COPY.noPhoneText}</span>
      </div>
    </div>
  );
}
