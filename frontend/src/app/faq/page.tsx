import { FaqAccordion } from '../../components/marketing/FaqAccordion';
import { PublicPageLayout } from '../../components/marketing/PublicPageLayout';
import { resolveCanonicalOrigin } from '../../lib/seo/config';
import { buildBreadcrumbJsonLd, buildFaqJsonLd } from '../../lib/seo/jsonLd';
import { buildPublicPageMetadata } from '../../lib/seo/metadata';
import { PUBLIC_ROUTE_REGISTRY } from '../../lib/seo/routes';
import { FAQ_ENTRIES } from '../../lib/site/faq';

export const generateMetadata = () => buildPublicPageMetadata('faq');

export default function FaqPage() {
  const origin = resolveCanonicalOrigin();
  const breadcrumbs = [
    { name: 'Home', path: PUBLIC_ROUTE_REGISTRY.home.path },
    { name: 'FAQs', path: PUBLIC_ROUTE_REGISTRY.faq.path },
  ];

  const categories = ['General', 'Customers', 'Shop Owners', 'Privacy'] as const;

  return (
    <PublicPageLayout
      breadcrumbs={breadcrumbs}
      heading="Frequently asked questions"
      intro="Clear answers about PrintDesk shop registration, QR sharing, file formats, photo layouts, and file deletion timelines."
      jsonLd={[buildBreadcrumbJsonLd(origin, breadcrumbs), buildFaqJsonLd(FAQ_ENTRIES)]}
      containerWidth="narrow"
    >
      {categories.map((category) => (
        <section key={category} className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold text-[var(--color-text-primary)]">{category}</h2>
          <FaqAccordion entries={FAQ_ENTRIES.filter((entry) => entry.category === category)} />
        </section>
      ))}
    </PublicPageLayout>
  );
}
