import { FILE_EXPIRY_HOURS_OPTIONS } from '@printdesk/contracts';
import {
  AfterPrintDeskGraphic,
  BeforeWhatsappGraphic,
  ComparisonRowIcon,
} from './BeforeAfterGraphics';

const MIN_EXPIRY = FILE_EXPIRY_HOURS_OPTIONS[0];
const MAX_EXPIRY = FILE_EXPIRY_HOURS_OPTIONS[FILE_EXPIRY_HOURS_OPTIONS.length - 1];

const BEFORE_ITEMS = [
  {
    icon: 'M4 5.5A1.5 1.5 0 0 1 5.5 4h2l1 3-1.5 1a9 9 0 0 0 4 4l1-1.5 3 1v2A1.5 1.5 0 0 1 13.5 15 10.5 10.5 0 0 1 4 5.5z',
    text: 'Dictate shop phone number and wait for customer to message.',
  },
  {
    icon: 'M4 5h12M4 10h8M4 15h10',
    text: 'Customer uploads mix into busy personal WhatsApp threads.',
  },
  {
    icon: 'M3 5.5A1.5 1.5 0 0 1 4.5 4H8l1.5 2h6A1.5 1.5 0 0 1 17 7.5v7A1.5 1.5 0 0 1 15.5 16h-11A1.5 1.5 0 0 1 3 14.5v-9z',
    text: 'Search chats, download to desktop folders, and leave customer files behind.',
  },
] as const;

const AFTER_ITEMS = [
  {
    icon: 'M3 3h5v5H3zm9 0h5v5h-5zM3 12h5v5H3zm9 0h5v5h-5z',
    text: 'Customer scans permanent shop QR and submits files in seconds.',
  },
  {
    icon: 'M5 13V6h10v7M7 13v4h6v-4',
    text: 'Operator prints PDFs directly or builds 300 DPI passport sheets from one queue.',
  },
  {
    icon: 'M10 3L4 5.5v4.5c0 3.5 2.4 6.4 6 7.3 3.6-.9 6-3.8 6-7.3V5.5L10 3z',
    text: `Downloads are opt-in only, and online files auto-expire in ${MIN_EXPIRY}h–${MAX_EXPIRY}h.`,
  },
] as const;

/**
 * Box-free editorial comparison contrasting WhatsApp file chaos with PrintDesk's QR-to-printer flow.
 */
export function BeforeAfterSection() {
  return (
    <section className="flex flex-col gap-5">
      <h2 className="text-xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-2xl">
        Traditional counter vs PrintDesk
      </h2>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
        <div className="border-t-2 border-[var(--color-danger)] pt-4">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                Before: WhatsApp &amp; manual sorting
              </h3>
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                Mixed chats, slow downloads, messy PC folders
              </p>
            </div>
            <BeforeWhatsappGraphic />
          </div>
          <ol className="space-y-3 text-xs text-[var(--color-text-secondary)]">
            {BEFORE_ITEMS.map((item) => (
              <li key={item.text} className="flex items-start gap-2.5">
                <ComparisonRowIcon pathD={item.icon} tone="danger" />
                <span>{item.text}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="border-t-2 border-[var(--color-success)] pt-4">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                After: PrintDesk QR &amp; counter queue
              </h3>
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                Scan QR → clean print queue → automatic expiry
              </p>
            </div>
            <AfterPrintDeskGraphic />
          </div>
          <ol className="space-y-3 text-xs text-[var(--color-text-primary)]">
            {AFTER_ITEMS.map((item) => (
              <li key={item.text} className="flex items-start gap-2.5">
                <ComparisonRowIcon pathD={item.icon} tone="success" />
                <span>{item.text}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
