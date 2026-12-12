const COMPARISON_ROWS = [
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
] as const;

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

      <div className="hidden overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] md:block">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">
            Customer experience versus operator workspace overview
          </caption>
          <thead>
            <tr className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] text-xs uppercase text-[var(--color-text-secondary)]">
              <th scope="col" className="px-4 py-3 font-semibold">
                Area
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Customer Flow
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Shop Operator Flow
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border-subtle)]">
            {COMPARISON_ROWS.map(([area, customer, operator]) => (
              <tr key={area}>
                <th scope="row" className="px-4 py-3 font-medium text-[var(--color-text-primary)]">
                  {area}
                </th>
                <td className="px-4 py-3 text-[var(--color-text-secondary)]">{customer}</td>
                <td className="px-4 py-3 text-[var(--color-text-secondary)]">{operator}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
