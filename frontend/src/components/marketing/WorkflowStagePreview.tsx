import { DEFAULT_FILE_EXPIRY_HOURS } from '@printdesk/contracts';

/**
 * Lightweight animated miniature UI slice for each of the 6 customer-to-printer steps.
 */
export function WorkflowStagePreview({ stepId }: { stepId: number }) {
  switch (stepId) {
    case 1:
      return (
        <div className="flex items-center gap-3 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-3 text-xs">
          <div className="relative h-11 w-11 shrink-0 rounded-[var(--radius-sm)] border border-[var(--color-text-primary)] bg-[var(--color-qr-canvas)] p-1">
            <svg viewBox="0 0 24 24" className="h-full w-full" aria-hidden="true">
              <path d="M2 2h7v7H2zm13 0h7v7h-7zM2 15h7v7H2z" fill="var(--color-text-primary)" />
              <rect x="14" y="14" width="6" height="6" fill="var(--color-accent)" />
            </svg>
            <div className="pd-scan-line absolute left-0.5 right-0.5 top-1 h-0.5 bg-[var(--color-accent)]" />
          </div>
          <div>
            <div className="font-semibold text-[var(--color-text-primary)]">
              Sai Xerox &amp; Print
            </div>
            <div className="text-[var(--color-text-secondary)]">
              Ready to receive files · No login needed
            </div>
          </div>
        </div>
      );
    case 2:
      return (
        <div className="space-y-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-3 text-xs">
          <div className="text-[var(--color-text-secondary)]">Your name *</div>
          <div className="rounded-[var(--radius-sm)] border border-[var(--color-accent)] bg-[var(--color-canvas)] px-2.5 py-2 font-medium text-[var(--color-text-primary)]">
            Kalyan Rao
            <span className="pd-live-blink text-[var(--color-accent)]" aria-hidden="true">
              |
            </span>
          </div>
        </div>
      );
    case 3:
      return (
        <div className="space-y-2 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-3 text-xs">
          <div className="flex justify-between">
            <span className="text-[var(--color-text-primary)]">Aadhaar.pdf · Photo.jpg</span>
            <span className="font-medium text-[var(--color-accent)]">Uploading…</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-border-subtle)]">
            <div className="pd-upload-fill h-full rounded-full bg-[var(--color-accent)]" />
          </div>
          <div className="text-[var(--color-text-secondary)]">
            Delete after: {DEFAULT_FILE_EXPIRY_HOURS} hours · Downloads: Off
          </div>
        </div>
      );
    case 4:
      return (
        <div className="flex items-center gap-3 rounded-[var(--radius-sm)] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] p-3 text-xs">
          <div className="pd-success-pop flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-success)] font-bold text-[var(--color-text-inverse)]">
            ✓
          </div>
          <div>
            <div className="font-semibold text-[var(--color-success)]">
              Files sent successfully!
            </div>
            <div className="text-[var(--color-text-secondary)]">
              2 files · 1.6 MB · Private tracking active
            </div>
          </div>
        </div>
      );
    case 5:
      return (
        <div className="space-y-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-3 text-xs">
          <div className="flex items-center justify-between font-semibold">
            <span className="text-[var(--color-text-primary)]">PD-1001 · Kalyan Rao</span>
            <span className="inline-flex items-center gap-1.5 text-[var(--color-success)]">
              <span className="pd-live-blink h-2 w-2 rounded-full bg-[var(--color-success)]" />
              Received
            </span>
          </div>
          <div className="text-[var(--color-text-secondary)]">
            2 files · Expires in {DEFAULT_FILE_EXPIRY_HOURS - 1}h 59m
          </div>
        </div>
      );
    default:
      return (
        <div className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-3 text-xs">
          <div className="flex items-center gap-2.5">
            <svg
              className="pd-sheet-feed h-7 w-7 shrink-0 text-[var(--color-accent)]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              aria-hidden="true"
            >
              <path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
              <rect x="6" y="14" width="12" height="7" />
            </svg>
            <span className="text-[var(--color-text-primary)]">
              Print Selected (2) · Native Dialog
            </span>
          </div>
          <span className="font-semibold text-[var(--color-accent)]">Print</span>
        </div>
      );
  }
}
