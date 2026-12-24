import { DEFAULT_FILE_EXPIRY_HOURS, FILE_EXPIRY_HOURS_OPTIONS } from '@printdesk/contracts';

export const HERO_SLIDE_TITLES = [
  '1 / 4 · Scan QR to Queue',
  '2 / 4 · Native PDF Print',
  '3 / 4 · 300 DPI Photo Sheets',
  '4 / 4 · Private & Auto-Expiring',
] as const;

const EXPIRY_LIST = FILE_EXPIRY_HOURS_OPTIONS.map((h) => `${h}h`).join(', ');

function QrQueueSlide() {
  return (
    <div className="w-full shrink-0 p-3.5 sm:p-4 flex flex-col">
      <div className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
        <div className="sm:w-40 shrink-0 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-canvas)] p-2.5 sm:p-3 flex sm:flex-col items-center gap-3 sm:gap-1.5">
          <div className="relative h-12 w-12 sm:h-14 sm:w-14 shrink-0 rounded-[var(--radius-sm)] border border-[var(--color-text-primary)] p-1 bg-[var(--color-qr-canvas)]">
            <svg viewBox="0 0 36 36" className="h-full w-full" aria-hidden="true">
              <path
                d="M0 0h12v12H0zm24 0h12v12H24zM0 24h12v12H0z"
                fill="var(--color-text-primary)"
              />
              <path d="M3 3h6v6H3zm24 0h6v6h-6zM3 27h6v6H3z" fill="var(--color-qr-canvas)" />
              <path
                d="M5 5h2v2H5zm24 0h2v2h-2zM5 29h2v2H5zm11-15h6v6h-6zm0 12h8v4h-8z"
                fill="var(--color-text-primary)"
              />
              <path d="M16 4h4v4h-4zm10 12h6v4h-6zm2 10h8v8h-8z" fill="var(--color-accent)" />
            </svg>
            <div className="pd-scan-line absolute left-1 right-1 top-1 h-0.5 bg-[var(--color-accent)]" />
          </div>
          <div className="min-w-0 sm:text-center">
            <div className="text-xs font-semibold text-[var(--color-text-primary)]">
              Sai Xerox Counter
            </div>
            <div className="text-xs text-[var(--color-text-secondary)]">Scan QR to send files</div>
          </div>
        </div>
        <div className="hidden sm:flex flex-col items-center justify-center w-8 shrink-0">
          <div className="relative h-px w-full bg-[var(--color-border-strong)]">
            <div className="pd-dot-travel absolute -top-1 left-0 h-2 w-2 rounded-full bg-[var(--color-accent)]" />
          </div>
        </div>
        <div className="flex-1 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-[var(--color-border-subtle)] bg-[var(--color-canvas)] px-3 py-1.5 text-xs">
            <span className="font-semibold text-[var(--color-text-primary)]">Print Queue</span>
            <span className="font-mono tabular-nums text-[var(--color-text-secondary)]">
              PD-1001
            </span>
          </div>
          <div className="divide-y divide-[var(--color-border-subtle)] text-xs">
            <div className="flex items-center justify-between px-3 py-2">
              <span className="font-medium text-[var(--color-text-primary)] truncate">
                Application.pdf
              </span>
              <span className="font-semibold text-[var(--color-accent)] shrink-0">Print</span>
            </div>
            <div className="flex items-center justify-between px-3 py-2">
              <span className="font-medium text-[var(--color-text-primary)] truncate">
                Passport.jpg
              </span>
              <span className="font-semibold text-[var(--color-accent)] shrink-0">Edit</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Renders the 4 balanced workflow slides for the hero swipe slider without nested boxes or hex colors.
 */
export function HeroSliderSlides() {
  return (
    <>
      <QrQueueSlide />
      <div className="w-full shrink-0 p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 text-xs">
        <div className="flex items-center justify-between border-b border-[var(--color-border-subtle)] pb-2">
          <span className="font-semibold text-[var(--color-text-primary)]">
            Direct PDF Printing
          </span>
          <span className="font-mono tabular-nums text-[var(--color-text-secondary)]">
            PD-1001 · Kalyan
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 py-1">
          <div className="flex items-center gap-2.5 min-w-0">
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
              <div className="font-medium text-[var(--color-text-primary)] truncate">
                Application_Form.pdf
              </div>
              <div className="text-[var(--color-text-secondary)]">A4 · 2 copies · Duplex</div>
            </div>
          </div>
          <span className="rounded-[var(--radius-sm)] bg-[var(--color-accent)] px-2.5 py-1.5 font-semibold text-[var(--color-accent-foreground)] shrink-0">
            Print Selected
          </span>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-[var(--color-border-subtle)] pt-2 text-[var(--color-text-secondary)]">
          <span>USB &amp; network printers</span>
          <span>Zero watermarks</span>
        </div>
      </div>

      <div className="w-full shrink-0 p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 text-xs">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="font-semibold text-[var(--color-text-primary)]">
              300 DPI Passport Sheets
            </div>
            <div className="text-[var(--color-text-secondary)] leading-relaxed">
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

      <div className="w-full shrink-0 p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 text-xs">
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
