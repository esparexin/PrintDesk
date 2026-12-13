import type { ReactNode } from 'react';

interface ShowcaseItem {
  title: string;
  subtitle: string;
  shapes: ReactNode;
}

const C = {
  accent: 'var(--color-accent)',
  light: 'var(--color-accent-light)',
  subtle: 'var(--color-accent-subtle)',
  surface: 'var(--color-surface)',
  inv: 'var(--color-surface-inverse)',
  border: 'var(--color-border-strong)',
  sec: 'var(--color-text-secondary)',
} as const;

const SHOWCASE_ITEMS: readonly ShowcaseItem[] = [
  {
    title: 'Counter QR & Sharing',
    subtitle: 'Scan once, no phone app required',
    shapes: (
      <>
        <rect x="10" y="10" width="32" height="36" rx="4" fill={C.accent} />
        <rect x="16" y="16" width="8" height="8" rx="1" fill={C.surface} />
        <rect x="28" y="16" width="8" height="8" rx="1" fill={C.surface} />
        <rect x="16" y="28" width="8" height="8" rx="1" fill={C.surface} />
        <rect x="28" y="28" width="8" height="8" rx="1" fill={C.light} />
        <rect x="50" y="16" width="28" height="6" rx="3" fill={C.inv} />
        <rect x="50" y="26" width="22" height="5" rx="2.5" fill={C.sec} />
        <rect x="50" y="35" width="18" height="5" rx="2.5" fill={C.light} />
      </>
    ),
  },
  {
    title: 'Passport & Photo Sheets',
    subtitle: 'Accurate physical-size sheet layout',
    shapes: (
      <>
        <rect x="14" y="8" width="60" height="40" rx="4" fill={C.surface} stroke={C.border} />
        <rect x="20" y="13" width="14" height="14" rx="2" fill={C.subtle} stroke={C.accent} />
        <rect x="37" y="13" width="14" height="14" rx="2" fill={C.subtle} stroke={C.accent} />
        <rect x="54" y="13" width="14" height="14" rx="2" fill={C.subtle} stroke={C.accent} />
        <rect x="20" y="30" width="14" height="13" rx="2" fill={C.subtle} stroke={C.light} />
        <rect x="37" y="30" width="14" height="13" rx="2" fill={C.subtle} stroke={C.light} />
        <rect x="54" y="30" width="14" height="13" rx="2" fill={C.subtle} stroke={C.light} />
      </>
    ),
  },
  {
    title: 'PDF Preview & Native Print',
    subtitle: 'Original quality on counter printers',
    shapes: (
      <>
        <rect x="12" y="10" width="24" height="36" rx="3" fill={C.surface} stroke={C.accent} />
        <rect x="17" y="16" width="14" height="4" rx="2" fill={C.inv} />
        <rect x="17" y="23" width="10" height="3" rx="1.5" fill={C.sec} />
        <rect x="17" y="29" width="14" height="3" rx="1.5" fill={C.light} />
        <rect x="44" y="18" width="32" height="20" rx="4" fill={C.inv} />
        <rect x="50" y="10" width="20" height="8" rx="2" fill={C.subtle} />
        <rect x="50" y="34" width="20" height="12" rx="2" fill={C.surface} stroke={C.border} />
      </>
    ),
  },
];

/**
 * Compact vector illustrations representing PrintDesk's core sharing, photo sheet, and PDF workflows.
 */
export function FeatureShowcaseVisuals() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {SHOWCASE_ITEMS.map((item) => (
        <div
          key={item.title}
          className="flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-3 sm:flex-col sm:items-start"
        >
          <svg
            viewBox="0 0 88 56"
            width="88"
            height="56"
            aria-hidden="true"
            className="h-12 w-auto shrink-0 sm:h-14"
          >
            <rect width="88" height="56" rx="8" fill="var(--color-canvas)" />
            {item.shapes}
          </svg>
          <div>
            <p className="text-sm font-semibold text-[var(--color-text-primary)]">{item.title}</p>
            <p className="text-xs text-[var(--color-text-secondary)]">{item.subtitle}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
