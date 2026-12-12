import { AboutComparisonTable } from '../../components/marketing/AboutComparisonTable';
import { PrivacySection } from '../../components/marketing/PrivacySection';
import { PublicPageLayout } from '../../components/marketing/PublicPageLayout';
import { resolveCanonicalOrigin } from '../../lib/seo/config';
import { buildBreadcrumbJsonLd } from '../../lib/seo/jsonLd';
import { buildPublicPageMetadata } from '../../lib/seo/metadata';
import { PUBLIC_ROUTE_REGISTRY } from '../../lib/seo/routes';
import { PRIVACY_CONTROLS } from '../../lib/site/workflowData';

export const generateMetadata = () => buildPublicPageMetadata('about');

export default function AboutPage() {
  const origin = resolveCanonicalOrigin();
  const breadcrumbs = [
    { name: 'Home', path: PUBLIC_ROUTE_REGISTRY.home.path },
    { name: 'About', path: PUBLIC_ROUTE_REGISTRY.about.path },
  ];

  return (
    <PublicPageLayout
      breadcrumbs={breadcrumbs}
      heading="About PrintDesk"
      intro="PrintDesk is browser-based printing management software designed for local print shops, photocopy centers, and photo studios. PrintDesk is a software platform for shops—not a physical printing store."
      jsonLd={buildBreadcrumbJsonLd(origin, breadcrumbs)}
    >
      <section className="flex flex-col gap-4">
        <h2 className="text-2xl font-semibold tracking-tight text-[var(--color-text-primary)]">
          Customer and shop operator separation
        </h2>
        <AboutComparisonTable />
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-2xl font-semibold tracking-tight text-[var(--color-text-primary)]">
          Privacy and lifecycle principles
        </h2>
        <PrivacySection controls={PRIVACY_CONTROLS} />
      </section>
    </PublicPageLayout>
  );
}
