import type { ReactNode } from 'react';

interface ShowcaseItem {
  title: string;
  subtitle: string;
  shapes: ReactNode;
}

const SHOWCASE_ITEMS: readonly ShowcaseItem[] = [
  {
    title: 'Counter QR & Sharing',
    subtitle: 'Scan once, no phone app required',
    shapes: (
      <>
        <rect x="10" y="10" width="32" height="36" rx="4" fill="#1F4FE0" />
        <rect x="16" y="16" width="8" height="8" rx="1" fill="#FFFFFF" />
        <rect x="28" y="16" width="8" height="8" rx="1" fill="#FFFFFF" />
        <rect x="16" y="28" width="8" height="8" rx="1" fill="#FFFFFF" />
        <rect x="28" y="28" width="8" height="8" rx="1" fill="#A9BDF8" />
        <rect x="50" y="16" width="28" height="6" rx="3" fill="#101828" />
        <rect x="50" y="26" width="22" height="5" rx="2.5" fill="#475467" />
        <rect x="50" y="35" width="18" height="5" rx="2.5" fill="#A9BDF8" />
      </>
    ),
  },
  {
    title: 'Passport & Photo Sheets',
    subtitle: 'Accurate physical-size sheet layout',
    shapes: (
      <>
        <rect x="14" y="8" width="60" height="40" rx="4" fill="#FFFFFF" stroke="#D0D5DD" />
        <rect x="20" y="13" width="14" height="14" rx="2" fill="#EEF2FF" stroke="#1F4FE0" />
        <rect x="37" y="13" width="14" height="14" rx="2" fill="#EEF2FF" stroke="#1F4FE0" />
        <rect x="54" y="13" width="14" height="14" rx="2" fill="#EEF2FF" stroke="#1F4FE0" />
        <rect x="20" y="30" width="14" height="13" rx="2" fill="#EEF2FF" stroke="#A9BDF8" />
        <rect x="37" y="30" width="14" height="13" rx="2" fill="#EEF2FF" stroke="#A9BDF8" />
        <rect x="54" y="30" width="14" height="13" rx="2" fill="#EEF2FF" stroke="#A9BDF8" />
      </>
    ),
  },
  {
    title: 'PDF Preview & Native Print',
    subtitle: 'Original quality on counter printers',
    shapes: (
      <>
        <rect x="12" y="10" width="24" height="36" rx="3" fill="#FFFFFF" stroke="#1F4FE0" />
        <rect x="17" y="16" width="14" height="4" rx="2" fill="#101828" />
        <rect x="17" y="23" width="10" height="3" rx="1.5" fill="#475467" />
        <rect x="17" y="29" width="14" height="3" rx="1.5" fill="#A9BDF8" />
        <rect x="44" y="18" width="32" height="20" rx="4" fill="#101828" />
        <rect x="50" y="10" width="20" height="8" rx="2" fill="#EEF2FF" />
        <rect x="50" y="34" width="20" height="12" rx="2" fill="#FFFFFF" stroke="#D0D5DD" />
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
            <rect width="88" height="56" rx="8" fill="#F9FAFB" />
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
