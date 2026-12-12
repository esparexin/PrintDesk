import { HomeLandingSections } from '../components/marketing/HomeLandingSections';
import { JsonLdScript } from '../components/marketing/JsonLdScript';
import { MarketingShell } from '../components/marketing/MarketingShell';
import { resolveCanonicalOrigin } from '../lib/seo/config';
import {
  buildFaqJsonLd,
  buildOrganizationJsonLd,
  buildSoftwareApplicationJsonLd,
  buildWebSiteJsonLd,
} from '../lib/seo/jsonLd';
import { buildPublicPageMetadata } from '../lib/seo/metadata';
import { HOME_FAQ_ENTRIES } from '../lib/site/faq';

export const generateMetadata = () => buildPublicPageMetadata('home');

export default function HomePage() {
  const origin = resolveCanonicalOrigin();
  const structuredData = [
    buildOrganizationJsonLd(origin),
    buildWebSiteJsonLd(origin),
    buildSoftwareApplicationJsonLd(origin),
    buildFaqJsonLd(HOME_FAQ_ENTRIES),
  ];

  return (
    <MarketingShell>
      <JsonLdScript data={structuredData} />
      <HomeLandingSections />
    </MarketingShell>
  );
}
