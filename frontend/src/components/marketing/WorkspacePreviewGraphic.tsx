import { DEFAULT_FILE_EXPIRY_HOURS } from '@printdesk/contracts';
import type { WorkspaceTabKey } from '../../lib/site/homepageData';

/**
 * Frameless animated workspace preview slice rendered per selected capability tab.
 */
export function WorkspacePreviewGraphic({ tab }: { tab: WorkspaceTabKey }) {
  switch (tab) {
    case 'qr':
      return (
        <div className="flex items-center gap-4 border-l-2 border-[var(--color-accent)] py-1 pl-4 text-xs">
          <svg viewBox="0 0 56 64" className="h-16 w-14 shrink-0" aria-hidden="true">
            <rect
              x="6"
              y="2"
              width="44"
              height="60"
              rx="6"
              fill="none"
              stroke="var(--color-text-primary)"
              strokeWidth="1.75"
            />
            <rect
              x="14"
              y="14"
              width="28"
              height="18"
              rx="2"
              fill="var(--color-accent-subtle)"
              stroke="var(--color-accent)"
            />
            <path
              className="pd-sheet-feed"
              d="M28 28V18m0 0l-4 4m4-4l4 4"
              fill="none"
              stroke="var(--color-accent)"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M16 40h24"
              stroke="var(--color-border-strong)"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M20 47h16"
              stroke="var(--color-accent)"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          <div className="min-w-0 space-y-1">
            <div className="font-semibold text-[var(--color-text-primary)]">Sai Xerox Counter</div>
            <div className="text-[var(--color-text-secondary)]">
              Name: Kalyan · 2 files selected
            </div>
            <div className="font-medium text-[var(--color-accent)]">
              Delete after: {DEFAULT_FILE_EXPIRY_HOURS}h · Downloads: Off
            </div>
          </div>
        </div>
      );
    case 'queue':
      return (
        <div className="space-y-2 border-l-2 border-[var(--color-accent)] py-1 pl-4 text-xs">
          <div className="flex items-center justify-between font-semibold text-[var(--color-text-primary)]">
            <span>PD-1001 · Kalyan Rao</span>
            <span className="inline-flex items-center gap-1.5 text-[var(--color-success)]">
              <span className="pd-live-blink h-2 w-2 rounded-full bg-[var(--color-success)]" />
              Received
            </span>
          </div>
          <div className="flex justify-between border-t border-[var(--color-border-subtle)] pt-1.5 text-[var(--color-text-secondary)]">
            <span>Resume.pdf · 3 pages</span>
            <span className="font-medium text-[var(--color-accent)]">Open · Print</span>
          </div>
          <div className="flex justify-between border-t border-[var(--color-border-subtle)] pt-1.5 text-[var(--color-text-secondary)]">
            <span>Passport.jpg · 1.2 MB</span>
            <span className="font-medium text-[var(--color-accent)]">Open · Edit · Print</span>
          </div>
        </div>
      );
    case 'print':
      return (
        <div className="flex items-center gap-4 border-l-2 border-[var(--color-accent)] py-1 pl-4 text-xs">
          <svg
            className="pd-sheet-feed h-12 w-12 shrink-0 text-[var(--color-accent)]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
            <rect x="6" y="14" width="12" height="7" />
          </svg>
          <div className="min-w-0 space-y-1">
            <div className="font-semibold text-[var(--color-text-primary)]">
              Resume.pdf · Print Selected
            </div>
            <div className="text-[var(--color-text-secondary)]">
              Original quality · A4 · Duplex · USB/Network printer
            </div>
          </div>
        </div>
      );
    case 'editor':
      return (
        <div className="flex items-center gap-4 border-l-2 border-[var(--color-accent)] py-1 pl-4 text-xs">
          <svg viewBox="0 0 64 52" className="h-12 w-16 shrink-0" aria-hidden="true">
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
          <div className="min-w-0 space-y-1">
            <div className="font-semibold text-[var(--color-text-primary)]">
              4×6 in Sheet (8 Passport Photos)
            </div>
            <div className="text-[var(--color-text-secondary)]">
              35×45 mm · Cutting guides · 300 DPI · Zero watermarks
            </div>
          </div>
        </div>
      );
  }
}
