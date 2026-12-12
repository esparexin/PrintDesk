/**
 * Lightweight vector visuals representing PrintDesk's core printing and preparation concepts.
 */
export function FeatureShowcaseVisuals() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <div className="rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4">
        <svg
          viewBox="0 0 240 120"
          width="240"
          height="120"
          role="img"
          aria-label="Illustration of a customer scanning a print shop QR poster"
          className="h-auto w-full"
        >
          <rect width="240" height="120" rx="8" fill="#F9FAFB" />
          <rect x="28" y="20" width="76" height="80" rx="8" fill="#FFFFFF" stroke="#D0D5DD" />
          <rect x="42" y="34" width="48" height="48" rx="4" fill="#1F4FE0" />
          <rect x="50" y="42" width="14" height="14" fill="#FFFFFF" />
          <rect x="68" y="42" width="14" height="14" fill="#FFFFFF" />
          <rect x="50" y="60" width="14" height="14" fill="#FFFFFF" />
          <rect x="68" y="60" width="14" height="14" fill="#A9BDF8" />
          <rect x="128" y="30" width="84" height="60" rx="6" fill="#EEF2FF" />
          <rect x="140" y="44" width="60" height="8" rx="4" fill="#101828" />
          <rect x="140" y="60" width="44" height="8" rx="4" fill="#475467" />
        </svg>
        <p className="mt-2 text-xs font-medium text-[var(--color-text-primary)]">
          Counter QR &amp; Mobile Sharing
        </p>
      </div>

      <div className="rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4">
        <svg
          viewBox="0 0 240 120"
          width="240"
          height="120"
          role="img"
          aria-label="Illustration of passport photo arrangement on an A4 print sheet"
          className="h-auto w-full"
        >
          <rect width="240" height="120" rx="8" fill="#F9FAFB" />
          <rect x="44" y="16" width="152" height="88" rx="6" fill="#FFFFFF" stroke="#D0D5DD" />
          <rect x="60" y="28" width="28" height="32" rx="3" fill="#EEF2FF" stroke="#1F4FE0" />
          <rect x="96" y="28" width="28" height="32" rx="3" fill="#EEF2FF" stroke="#1F4FE0" />
          <rect x="132" y="28" width="28" height="32" rx="3" fill="#EEF2FF" stroke="#1F4FE0" />
          <rect x="60" y="66" width="28" height="28" rx="3" fill="#EEF2FF" stroke="#A9BDF8" />
          <rect x="96" y="66" width="28" height="28" rx="3" fill="#EEF2FF" stroke="#A9BDF8" />
          <rect x="132" y="66" width="28" height="28" rx="3" fill="#EEF2FF" stroke="#A9BDF8" />
        </svg>
        <p className="mt-2 text-xs font-medium text-[var(--color-text-primary)]">
          Passport &amp; Multi-Photo Sheets
        </p>
      </div>

      <div className="rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4">
        <svg
          viewBox="0 0 240 120"
          width="240"
          height="120"
          role="img"
          aria-label="Illustration of PDF page selection and direct office printing"
          className="h-auto w-full"
        >
          <rect width="240" height="120" rx="8" fill="#F9FAFB" />
          <rect
            x="34"
            y="22"
            width="54"
            height="76"
            rx="6"
            fill="#FFFFFF"
            stroke="#1F4FE0"
            strokeWidth="2"
          />
          <rect x="44" y="34" width="34" height="8" rx="4" fill="#101828" />
          <rect x="44" y="48" width="28" height="6" rx="3" fill="#475467" />
          <rect x="44" y="60" width="34" height="6" rx="3" fill="#A9BDF8" />
          <rect x="116" y="36" width="90" height="52" rx="8" fill="#101828" />
          <rect x="132" y="22" width="58" height="18" rx="3" fill="#EEF2FF" />
          <rect x="132" y="68" width="58" height="30" rx="3" fill="#FFFFFF" stroke="#D0D5DD" />
        </svg>
        <p className="mt-2 text-xs font-medium text-[var(--color-text-primary)]">
          PDF Prep &amp; Browser Printing
        </p>
      </div>
    </div>
  );
}
