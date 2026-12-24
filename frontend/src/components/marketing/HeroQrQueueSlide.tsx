/**
 * Slide 1 showing the counter QR standee paired with the live print queue preview.
 */
export function HeroQrQueueSlide() {
  return (
    <div className="flex w-full shrink-0 flex-col p-3.5 sm:p-4">
      <div className="flex flex-1 flex-col items-stretch gap-2.5 sm:flex-row sm:items-center sm:gap-3">
        <div className="flex shrink-0 items-center gap-3 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-canvas)] p-2.5 sm:w-40 sm:flex-col sm:gap-1.5 sm:p-3">
          <div className="relative h-12 w-12 shrink-0 rounded-[var(--radius-sm)] border border-[var(--color-text-primary)] bg-[var(--color-qr-canvas)] p-1 sm:h-14 sm:w-14">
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

        <div className="hidden w-8 shrink-0 flex-col items-center justify-center sm:flex">
          <div className="relative h-px w-full bg-[var(--color-border-strong)]">
            <div className="pd-dot-travel absolute -top-1 left-0 h-2 w-2 rounded-full bg-[var(--color-accent)]" />
          </div>
        </div>

        <div className="flex flex-1 flex-col justify-between overflow-hidden rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)]">
          <div className="flex items-center justify-between border-b border-[var(--color-border-subtle)] bg-[var(--color-canvas)] px-3 py-1.5 text-xs">
            <span className="font-semibold text-[var(--color-text-primary)]">Print Queue</span>
            <span className="font-mono tabular-nums text-[var(--color-text-secondary)]">
              PD-1001
            </span>
          </div>
          <div className="divide-y divide-[var(--color-border-subtle)] text-xs">
            <div className="flex items-center justify-between px-3 py-2">
              <span className="truncate font-medium text-[var(--color-text-primary)]">
                Application.pdf
              </span>
              <span className="shrink-0 font-semibold text-[var(--color-accent)]">Print</span>
            </div>
            <div className="flex items-center justify-between px-3 py-2">
              <span className="truncate font-medium text-[var(--color-text-primary)]">
                Passport.jpg
              </span>
              <span className="shrink-0 font-semibold text-[var(--color-accent)]">Edit</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
