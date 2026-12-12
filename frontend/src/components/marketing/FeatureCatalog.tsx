import type { FeatureCategory } from '../../lib/site/featuresData';

export interface FeatureCatalogProps {
  categories: readonly FeatureCategory[];
}

/**
 * Groups verified implemented capabilities separately from upcoming modules without badge clutter.
 */
export function FeatureCatalog({ categories }: FeatureCatalogProps) {
  const core = categories.filter((c) => c.availability === 'core');
  const upcoming = categories.filter((c) => c.availability === 'upcoming');

  return (
    <div className="flex flex-col gap-10">
      <div>
        <div className="border-b border-[var(--color-border-subtle)] pb-3">
          <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">
            Core shop &amp; QR foundation
          </h2>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Built for shop accounts, counter QR posters, and role permissions once your shop is
            active.
          </p>
        </div>
        {core.map((cat) => (
          <div key={cat.id} className="mt-6">
            <h3 className="text-base font-semibold text-[var(--color-accent)]">{cat.title}</h3>
            <ul className="mt-3 grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              {cat.items.map((item) => (
                <li key={item.title} className="border-l-2 border-[var(--color-accent)] pl-3">
                  <div className="text-sm font-medium text-[var(--color-text-primary)]">
                    {item.title}
                  </div>
                  <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                    {item.description}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div>
        <div className="border-b border-[var(--color-border-subtle)] pb-3">
          <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">
            Upcoming sharing, printing &amp; photo editing
          </h2>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Planned workflow modules for customer uploads, standard PDF printing, photo tools, and
            automatic file expiry.
          </p>
        </div>
        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-2">
          {upcoming.map((cat) => (
            <div key={cat.id}>
              <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
                {cat.title}
              </h3>
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">{cat.summary}</p>
              <ul className="mt-3 space-y-3">
                {cat.items.map((item) => (
                  <li
                    key={item.title}
                    className="border-l-2 border-[var(--color-border-strong)] pl-3"
                  >
                    <div className="text-sm font-medium text-[var(--color-text-primary)]">
                      {item.title}
                    </div>
                    <p className="mt-0.5 text-sm text-[var(--color-text-secondary)]">
                      {item.description}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
