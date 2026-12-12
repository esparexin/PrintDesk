/**
 * GEO comparison table distinguishing customer storefront responsibilities from shop workspace tools.
 */
export function AboutComparisonTable() {
  const rows = [
    ['Account requirement', 'No login or app download', 'Email OTP sign-in (Owner or Operator)'],
    [
      'Entry point',
      'Permanent counter QR /s/shop-slug',
      'Multi-shop operator workspace (/dashboard)',
    ],
    [
      'Core actions',
      'Verify shop, upload files & set expiry (V1)',
      'Prepare PDFs/photos, print layouts, manage staff',
    ],
    [
      'Privacy scope',
      'Private order access & temporary storage',
      'Shop-scoped isolation enforced on server',
    ],
  ] as const;

  return (
    <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)]">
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
          {rows.map(([area, customer, operator]) => (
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
  );
}
