import { DataTable, type DataTableColumn } from '../ui/DataTable';

type ComparisonRow = readonly [area: string, customer: string, operator: string];

const COMPARISON_ROWS: readonly ComparisonRow[] = [
  [
    'Account requirement',
    'No login or app download',
    'Email verification sign-in (Owner or Staff)',
  ],
  ['Entry point', 'Permanent shop QR counter link', 'Multi-shop operator dashboard'],
  [
    'Core actions',
    'Check shop name, share files & set expiry (upcoming)',
    'Preview & print PDFs, edit photo sheets, manage staff',
  ],
  ['Privacy scope', 'Private order access & scheduled cleanup', 'Shop-level access isolation'],
];

const COLUMNS: readonly DataTableColumn<ComparisonRow>[] = [
  {
    key: 'area',
    header: 'Area',
    cellClassName: 'font-medium text-[var(--color-text-primary)]',
    renderCell: ([area]) => area,
  },
  {
    key: 'customer',
    header: 'Customer Flow',
    cellClassName: 'text-[var(--color-text-secondary)]',
    renderCell: ([, customer]) => customer,
  },
  {
    key: 'operator',
    header: 'Shop Operator Flow',
    cellClassName: 'text-[var(--color-text-secondary)]',
    renderCell: ([, , operator]) => operator,
  },
];

/**
 * Accessible comparison view: stacked cards on mobile and 3-column semantic table on tablet/desktop.
 */
export function AboutComparisonTable() {
  return (
    <>
      <dl className="divide-y divide-[var(--color-border-subtle)] rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] md:hidden">
        {COMPARISON_ROWS.map(([area, customer, operator]) => (
          <div key={area} className="flex flex-col gap-2 p-4">
            <dt className="text-sm font-semibold text-[var(--color-text-primary)]">{area}</dt>
            <dd className="text-sm text-[var(--color-text-secondary)]">
              <span className="font-medium text-[var(--color-text-primary)]">Customer: </span>
              {customer}
            </dd>
            <dd className="text-sm text-[var(--color-text-secondary)]">
              <span className="font-medium text-[var(--color-text-primary)]">Shop staff: </span>
              {operator}
            </dd>
          </div>
        ))}
      </dl>

      <DataTable
        caption="Customer experience versus operator workspace overview"
        columns={COLUMNS}
        rows={COMPARISON_ROWS}
        getRowKey={([area]) => area}
        density="comfortable"
        framed
        className="hidden md:block"
      />
    </>
  );
}
