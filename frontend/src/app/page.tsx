import { HomeLandingSections } from '../components/marketing/HomeLandingSections';
import { JsonLdScript } from '../components/marketing/JsonLdScript';
import { MarketingShell } from '../components/marketing/MarketingShell';
import { resolveCanonicalOrigin } from '../lib/seo/config';
import {
  buildOrganizationJsonLd,
  buildSoftwareApplicationJsonLd,
  buildWebSiteJsonLd,
} from '../lib/seo/jsonLd';
import { buildPublicPageMetadata } from '../lib/seo/metadata';

export const generateMetadata = () => buildPublicPageMetadata('home');

export default function HomePage() {
  const origin = resolveCanonicalOrigin();
  const structuredData = [
    buildOrganizationJsonLd(origin),
    buildWebSiteJsonLd(origin),
    buildSoftwareApplicationJsonLd(origin),
  ];

  return (
    <MarketingShell>
      <JsonLdScript data={structuredData} />
      <HomeLandingSections />
    </MarketingShell>
  );
}
