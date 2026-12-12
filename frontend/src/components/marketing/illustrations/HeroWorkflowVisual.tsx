/**
 * Original lightweight vector diagram illustrating PrintDesk's mobile QR-to-printer workflow.
 */
export function HeroWorkflowVisual() {
  return (
    <figure className="rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4 sm:p-5">
      <svg
        viewBox="0 0 520 320"
        width="520"
        height="320"
        role="img"
        aria-label="Diagram of customer phone scanning a PrintDesk counter QR code to send documents to a shop browser workspace and printer"
        className="h-auto w-full"
      >
        <rect width="520" height="320" rx="12" fill="#F9FAFB" />

        <rect
          x="24"
          y="48"
          width="118"
          height="204"
          rx="16"
          fill="#FFFFFF"
          stroke="#D0D5DD"
          strokeWidth="2"
        />
        <rect x="38" y="68" width="90" height="22" rx="4" fill="#EEF2FF" />
        <text x="83" y="83" textAnchor="middle" fontSize="11" fontWeight="600" fill="#1F4FE0">
          1. Scan QR
        </text>
        <rect x="48" y="102" width="70" height="70" rx="6" fill="#101828" />
        <rect x="56" y="110" width="20" height="20" rx="2" fill="#FFFFFF" />
        <rect x="90" y="110" width="20" height="20" rx="2" fill="#FFFFFF" />
        <rect x="56" y="144" width="20" height="20" rx="2" fill="#FFFFFF" />
        <rect x="90" y="144" width="20" height="20" rx="2" fill="#A9BDF8" />
        <rect x="38" y="186" width="90" height="24" rx="5" fill="#1F4FE0" />
        <text x="83" y="202" textAnchor="middle" fontSize="10" fontWeight="600" fill="#FFFFFF">
          Share PDF / Photo
        </text>
        <text x="83" y="234" textAnchor="middle" fontSize="10" fill="#475467">
          Customer Phone
        </text>

        <path d="M148 150 H182" stroke="#1F4FE0" strokeWidth="2.5" strokeDasharray="4 3" />
        <polygon points="182,145 192,150 182,155" fill="#1F4FE0" />

        <rect
          x="196"
          y="34"
          width="168"
          height="232"
          rx="12"
          fill="#FFFFFF"
          stroke="#1F4FE0"
          strokeWidth="2"
        />
        <rect x="196" y="34" width="168" height="32" rx="10" fill="#101828" />
        <text x="280" y="54" textAnchor="middle" fontSize="11" fontWeight="600" fill="#FFFFFF">
          2. Shop Workspace
        </text>
        <rect x="212" y="82" width="136" height="44" rx="6" fill="#F2F4F7" />
        <rect x="222" y="92" width="24" height="24" rx="4" fill="#1F4FE0" />
        <text x="256" y="103" fontSize="10" fontWeight="600" fill="#101828">
          invoice.pdf
        </text>
        <text x="256" y="116" fontSize="9" fill="#475467">
          2 copies · Expiry 24h
        </text>
        <rect x="212" y="136" width="136" height="60" rx="6" fill="#EEF2FF" />
        <rect x="224" y="148" width="24" height="32" rx="3" fill="#FFFFFF" stroke="#A9BDF8" />
        <rect x="254" y="148" width="24" height="32" rx="3" fill="#FFFFFF" stroke="#A9BDF8" />
        <rect x="284" y="148" width="24" height="32" rx="3" fill="#FFFFFF" stroke="#A9BDF8" />
        <rect x="314" y="148" width="24" height="32" rx="3" fill="#FFFFFF" stroke="#A9BDF8" />
        <text x="280" y="216" textAnchor="middle" fontSize="10" fill="#475467">
          Passport Photo Sheet
        </text>
        <rect x="220" y="228" width="120" height="24" rx="5" fill="#1F4FE0" />
        <text x="280" y="244" textAnchor="middle" fontSize="10" fontWeight="600" fill="#FFFFFF">
          Print in Browser
        </text>

        <path d="M368 150 H396" stroke="#1F4FE0" strokeWidth="2.5" strokeDasharray="4 3" />
        <polygon points="396,145 406,150 396,155" fill="#1F4FE0" />

        <rect
          x="410"
          y="92"
          width="88"
          height="118"
          rx="10"
          fill="#FFFFFF"
          stroke="#D0D5DD"
          strokeWidth="2"
        />
        <rect x="424" y="68" width="60" height="32" rx="4" fill="#EEF2FF" stroke="#A9BDF8" />
        <rect x="422" y="122" width="64" height="28" rx="4" fill="#101828" />
        <circle cx="474" cy="136" r="4" fill="#A9BDF8" />
        <rect x="426" y="164" width="56" height="32" rx="3" fill="#F2F4F7" />
        <text x="454" y="232" textAnchor="middle" fontSize="10" fontWeight="600" fill="#101828">
          3. Print &amp; Pickup
        </text>
      </svg>
      <figcaption className="mt-2.5 text-center text-xs text-[var(--color-text-secondary)]">
        Conceptual preview: shop QR setup supports onboarding; customer file sharing, PDF printing,
        and photo sheet editing are upcoming features.
      </figcaption>
    </figure>
  );
}
