/**
 * Lightweight CSS-animated inline SVG diagrams and icons for Before vs After comparison.
 */
export function BeforeWhatsappGraphic() {
  return (
    <svg viewBox="0 0 112 52" className="h-12 w-28 shrink-0" aria-hidden="true">
      <rect
        x="4"
        y="6"
        width="26"
        height="40"
        rx="3"
        fill="none"
        stroke="var(--color-danger)"
        strokeWidth="1.5"
      />
      <path
        d="M9 15h16M9 22h12"
        stroke="var(--color-danger)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <g className="pd-chat-drift">
        <circle cx="46" cy="18" r="3" fill="var(--color-danger)" />
        <circle cx="56" cy="24" r="2.5" fill="var(--color-border-strong)" />
        <circle cx="66" cy="18" r="3" fill="var(--color-danger)" />
      </g>
      <path
        d="M78 18h10l3 4h15v20H78V18z"
        fill="none"
        stroke="var(--color-text-secondary)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M84 30h16M84 35h12"
        stroke="var(--color-danger)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function AfterPrintDeskGraphic() {
  return (
    <svg viewBox="0 0 112 52" className="h-12 w-28 shrink-0" aria-hidden="true">
      <rect
        x="4"
        y="10"
        width="28"
        height="28"
        rx="3"
        fill="none"
        stroke="var(--color-success)"
        strokeWidth="1.5"
      />
      <path d="M9 15h7v7H9zm11 0h7v7h-7zM9 26h7v7H9z" fill="var(--color-success)" />
      <rect x="20" y="26" width="7" height="7" fill="var(--color-success-border)" />
      <g className="pd-print-glide">
        <path
          d="M44 24h22M60 19l6 5-6 5"
          fill="none"
          stroke="var(--color-success)"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <path
        d="M80 19V11h24v8M80 35h-3a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h30a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-3"
        fill="none"
        stroke="var(--color-text-primary)"
        strokeWidth="1.5"
      />
      <rect
        x="81"
        y="29"
        width="22"
        height="14"
        fill="none"
        stroke="var(--color-success)"
        strokeWidth="1.5"
      />
    </svg>
  );
}

export function ComparisonRowIcon({ pathD, tone }: { pathD: string; tone: 'danger' | 'success' }) {
  return (
    <svg
      className={`mt-0.5 h-4 w-4 shrink-0 ${
        tone === 'danger' ? 'text-[var(--color-danger)]' : 'text-[var(--color-success)]'
      }`}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
    >
      <path d={pathD} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
