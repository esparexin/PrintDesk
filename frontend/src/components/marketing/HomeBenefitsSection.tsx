import type { BenefitIconKey, WhyPrintDeskItem } from '../../lib/site/homepageData';

function BenefitIcon({ id, className }: { id: BenefitIconKey; className: string }) {
  const common = {
    viewBox: '0 0 20 20',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    'aria-hidden': true as const,
    className: `h-4 w-4 shrink-0 ${className}`,
  };
  switch (id) {
    case 'no-whatsapp':
      return (
        <svg {...common}>
          <path
            d="M4 4l12 12M6.5 3.5h7A2.5 2.5 0 0 1 16 6v6.5M4 7.5V14a2.5 2.5 0 0 0 2.5 2.5H13"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'qr-upload':
      return (
        <svg {...common}>
          <path
            d="M10 13V4m0 0L6.5 7.5M10 4l3.5 3.5M4 14.5v1A1.5 1.5 0 0 0 5.5 17h9a1.5 1.5 0 0 0 1.5-1.5v-1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'live-queue':
      return (
        <svg {...common}>
          <path d="M4 5h12M4 10h12M4 15h8" strokeLinecap="round" />
        </svg>
      );
    case 'pdf-photo':
      return (
        <svg {...common}>
          <rect x="4" y="3" width="12" height="14" rx="1.5" />
          <path d="M7.5 7.5h5M7.5 11h5" strokeLinecap="round" />
        </svg>
      );
    case 'controlled-downloads':
      return (
        <svg {...common}>
          <path
            d="M10 2.5L4 5v4.8c0 3.7 2.5 6.8 6 7.7 3.5-.9 6-4 6-7.7V5l-6-2.5z"
            strokeLinejoin="round"
          />
          <path d="M7.5 10l1.8 1.8 3.2-3.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'auto-expiry':
      return (
        <svg {...common}>
          <circle cx="10" cy="10.5" r="6.5" />
          <path d="M10 7v3.8l2.5 1.5M8 2.5h4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}

export interface HomeBenefitsSectionProps {
  items: readonly WhyPrintDeskItem[];
}

/**
 * Editorial 2-column mobile / 3-column desktop benefit grid highlighting speed and safety features.
 */
export function HomeBenefitsSection({ items }: HomeBenefitsSectionProps) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-5 lg:grid-cols-3 lg:gap-x-8 lg:gap-y-6">
      {items.map((item) => (
        <div key={item.id} className="border-t border-[var(--color-border-subtle)] pt-3">
          <div className="flex items-center gap-2">
            <BenefitIcon
              id={item.id}
              className={
                item.tone === 'success'
                  ? 'text-[var(--color-success)]'
                  : 'text-[var(--color-accent)]'
              }
            />
            <h3 className="text-xs font-semibold text-[var(--color-text-primary)] sm:text-sm">
              {item.title}
            </h3>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            {item.description}
          </p>
        </div>
      ))}
    </div>
  );
}
