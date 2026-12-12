import { FeatureCatalog } from '../../components/marketing/FeatureCatalog';
import { PublicPageLayout } from '../../components/marketing/PublicPageLayout';
import { FeatureShowcaseVisuals } from '../../components/marketing/illustrations/FeatureShowcaseVisuals';
import { resolveCanonicalOrigin } from '../../lib/seo/config';
import { buildBreadcrumbJsonLd } from '../../lib/seo/jsonLd';
import { buildPublicPageMetadata } from '../../lib/seo/metadata';
import { PUBLIC_ROUTE_REGISTRY } from '../../lib/seo/routes';
import { FEATURE_CATEGORIES } from '../../lib/site/featuresData';

export const generateMetadata = () => buildPublicPageMetadata('features');

export default function FeaturesPage() {
  const origin = resolveCanonicalOrigin();
  const breadcrumbs = [
    { name: 'Home', path: PUBLIC_ROUTE_REGISTRY.home.path },
    { name: 'Features', path: PUBLIC_ROUTE_REGISTRY.features.path },
  ];

  return (
    <PublicPageLayout
      breadcrumbs={breadcrumbs}
      heading="Features for print counters and photo studios"
      intro="Explore how PrintDesk brings together shop QR management, standard PDF printing, and advanced photo editing—clearly separating built shop tools from upcoming sharing, editing, and printing releases."
      jsonLd={buildBreadcrumbJsonLd(origin, breadcrumbs)}
    >
      <FeatureShowcaseVisuals />
      <FeatureCatalog categories={FEATURE_CATEGORIES} />
    </PublicPageLayout>
  );
}
