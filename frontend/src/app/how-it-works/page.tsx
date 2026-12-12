import { PublicPageLayout } from '../../components/marketing/PublicPageLayout';
import { WorkflowStepsSection } from '../../components/marketing/WorkflowStepsSection';
import { HeroWorkflowVisual } from '../../components/marketing/illustrations/HeroWorkflowVisual';
import { resolveCanonicalOrigin } from '../../lib/seo/config';
import { buildBreadcrumbJsonLd, buildHowToJsonLd } from '../../lib/seo/jsonLd';
import { buildPublicPageMetadata } from '../../lib/seo/metadata';
import { PUBLIC_ROUTE_REGISTRY } from '../../lib/seo/routes';
import { WORKFLOW_STEPS } from '../../lib/site/workflowData';

export const generateMetadata = () => buildPublicPageMetadata('howItWorks');

export default function HowItWorksPage() {
  const origin = resolveCanonicalOrigin();
  const breadcrumbs = [
    { name: 'Home', path: PUBLIC_ROUTE_REGISTRY.home.path },
    { name: 'How It Works', path: PUBLIC_ROUTE_REGISTRY.howItWorks.path },
  ];

  const howToJsonLd = buildHowToJsonLd(
    origin,
    'How PrintDesk works from QR scan to browser print',
    PUBLIC_ROUTE_REGISTRY.howItWorks.description,
    WORKFLOW_STEPS,
  );

  return (
    <PublicPageLayout
      breadcrumbs={breadcrumbs}
      heading="How PrintDesk works"
      intro="A five-step workflow connecting a customer’s phone camera with a print counter’s browser workspace and existing office printers."
      jsonLd={[buildBreadcrumbJsonLd(origin, breadcrumbs), howToJsonLd]}
    >
      <HeroWorkflowVisual />
      <WorkflowStepsSection steps={WORKFLOW_STEPS} showDetails />
    </PublicPageLayout>
  );
}
