import Link from 'next/link';
import type { BreadcrumbItem } from '../../lib/seo/jsonLd';

export interface PageBreadcrumbsProps {
  items: readonly BreadcrumbItem[];
}

/**
 * Crawlable visible breadcrumb navigation paired with BreadcrumbList structured data.
 */
export function PageBreadcrumbs({ items }: PageBreadcrumbsProps) {
  return (
    <nav aria-label="Breadcrumb" className="mb-4">
      <ol className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-text-secondary)]">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={item.path} className="flex items-center gap-2">
              {idx > 0 && <span aria-hidden="true">/</span>}
              {isLast ? (
                <span aria-current="page" className="font-medium text-[var(--color-text-primary)]">
                  {item.name}
                </span>
              ) : (
                <Link
                  href={item.path}
                  className="inline-flex min-h-11 items-center hover:text-[var(--color-accent)]"
                >
                  {item.name}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
