import { DEFAULT_FILE_EXPIRY_HOURS, FILE_EXPIRY_HOURS_OPTIONS } from '@printdesk/contracts';
import { HeroQrQueueSlide } from './HeroQrQueueSlide';

export const HERO_SLIDE_TITLES = [
  '1 / 4 · Scan QR to Queue',
  '2 / 4 · Native PDF Print',
  '3 / 4 · 300 DPI Photo Sheets',
  '4 / 4 · Private & Auto-Expiring',
] as const;

const EXPIRY_LIST = FILE_EXPIRY_HOURS_OPTIONS.map((h) => `${h}h`).join(', ');

/**
 * Renders the 4 balanced workflow slides for the hero swipe slider without nested boxes or hex colors.
 */
export function HeroSliderSlides() {
  return (
    <>
      <HeroQrQueueSlide />
      <div className="flex w-full shrink-0 flex-col justify-between gap-2.5 p-3.5 text-xs sm:p-4">
        <div className="flex items-center justify-between border-b border-[var(--color-border-subtle)] pb-2">
          <span className="font-semibold text-[var(--color-text-primary)]">
            Direct PDF Printing
          </span>
          <span className="font-mono tabular-nums text-[var(--color-text-secondary)]">
            PD-1001 · Kalyan
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 py-1">
          <div className="flex min-w-0 items-center gap-2.5">
            <svg
              className="pd-sheet-feed h-8 w-8 shrink-0 text-[var(--color-accent)]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
              <rect x="6" y="14" width="12" height="7" />
            </svg>
            <div className="min-w-0">
              <div className="truncate font-medium text-[var(--color-text-primary)]">
                Application_Form.pdf
              </div>
              <div className="text-[var(--color-text-secondary)]">A4 · 2 copies · Duplex</div>
            </div>
          </div>
          <span className="shrink-0 rounded-[var(--radius-sm)] bg-[var(--color-accent)] px-2.5 py-1.5 font-semibold text-[var(--color-accent-foreground)]">
            Print Selected
          </span>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-[var(--color-border-subtle)] pt-2 text-[var(--color-text-secondary)]">
          <span>USB &amp; network printers</span>
          <span>Zero watermarks</span>
        </div>
      </div>

      <div className="flex w-full shrink-0 flex-col justify-between gap-2.5 p-3.5 text-xs sm:p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="font-semibold text-[var(--color-text-primary)]">
              300 DPI Passport Sheets
            </div>
            <div className="leading-relaxed text-[var(--color-text-secondary)]">
              Freeform crop, background cleanup, and local face alignment.
            </div>
          </div>
          <svg viewBox="0 0 64 52" className="h-14 w-16 shrink-0" aria-hidden="true">
            <rect
              x="2"
              y="2"
              width="60"
              height="48"
              rx="2"
              fill="none"
              stroke="var(--color-border-strong)"
              strokeDasharray="3 2"
            />
            <path
              d="M8 7h18v16H8zm22 0h18v16H30zM8 27h18v16H8zm22 0h18v16H30z"
              fill="var(--color-accent-subtle)"
              stroke="var(--color-accent)"
            />
          </svg>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-[var(--color-border-subtle)] pt-2 text-[var(--color-text-primary)]">
          <span>4×6 in · 8 photos (35×45 mm)</span>
          <span className="text-[var(--color-text-secondary)]">Optional cutting guides</span>
        </div>
      </div>

      <div className="flex w-full shrink-0 flex-col justify-between gap-2.5 p-3.5 text-xs sm:p-4">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] pb-2">
          <div className="flex items-center gap-2 font-semibold text-[var(--color-success)]">
            <svg
              className="h-4 w-4 shrink-0"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              aria-hidden="true"
            >
              <path d="M10 2.5L4 5v4.8c0 3.7 2.5 6.8 6 7.7 3.5-.9 6-4 6-7.7V5l-6-2.5z" />
              <path d="M7.5 10l1.8 1.8 3.2-3.3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>Private &amp; Auto-Expiring</span>
          </div>
          <span className="font-mono tabular-nums text-[var(--color-success)]">
            {DEFAULT_FILE_EXPIRY_HOURS}h default
          </span>
        </div>
        <ul className="space-y-1.5 text-[var(--color-text-primary)]">
          <li>• Downloads stay off by default (customer opt-in only)</li>
          <li>• Auto-deletes after {EXPIRY_LIST}</li>
        </ul>
        <div className="border-t border-[var(--color-border-subtle)] pt-2 text-[var(--color-text-secondary)]">
          Customers can also delete files early from their tracking link.
        </div>
      </div>
    </>
  );
}
