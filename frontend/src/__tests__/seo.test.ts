import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MarketingHeader } from '../components/marketing/MarketingHeader';
import { MarketingFooter } from '../components/marketing/MarketingFooter';
import AboutPage from '../app/about/page';
import FaqPage from '../app/faq/page';
import FeaturesPage from '../app/features/page';
import HowItWorksPage from '../app/how-it-works/page';
import HomePage from '../app/page';
import robots from '../app/robots';
import sitemap from '../app/sitemap';
import { metadata as dashboardMetadata } from '../app/dashboard/layout';
import { metadata as loginMetadata } from '../app/login/layout';
import { metadata as registerMetadata } from '../app/register/layout';
import { metadata as storefrontMetadata } from '../app/s/[shopSlug]/layout';
import { metadata as trackMetadata } from '../app/track/[trackingToken]/layout';
import {
  isProductionIndexingAllowed,
  resolveCanonicalOrigin,
  SITE_CONFIG,
} from '../lib/seo/config';
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildHowToJsonLd,
  buildOrganizationJsonLd,
  buildSoftwareApplicationJsonLd,
} from '../lib/seo/jsonLd';
import { buildPublicPageMetadata } from '../lib/seo/metadata';
import { INDEXABLE_PUBLIC_ROUTES, PUBLIC_ROUTE_REGISTRY } from '../lib/seo/routes';
import { FAQ_ENTRIES } from '../lib/site/faq';
import { WORKFLOW_STEPS } from '../lib/site/workflowData';

describe('phase 04C centralized SEO, AEO, GEO & indexing rules', () => {
  it('allows indexing strictly on canonical production origin and blocks localhost/previews', () => {
    expect(
      isProductionIndexingAllowed({ nodeEnv: 'development', appUrl: SITE_CONFIG.productionOrigin }),
    ).toBe(false);
    expect(
      isProductionIndexingAllowed({ nodeEnv: 'production', appUrl: 'https://preview.vercel.app' }),
    ).toBe(false);
    expect(
      isProductionIndexingAllowed({
        nodeEnv: 'production',
        appUrl: SITE_CONFIG.backendProductionOrigin,
      }),
    ).toBe(false);
    expect(
      isProductionIndexingAllowed({ nodeEnv: 'production', appUrl: SITE_CONFIG.productionOrigin }),
    ).toBe(true);
    expect(resolveCanonicalOrigin({})).toBe(SITE_CONFIG.productionOrigin);
  });

  it('generates unique metadata, absolute frontend canonicals, and enforces noindex on private routes', () => {
    const prodEnv = { nodeEnv: 'production' as const, appUrl: SITE_CONFIG.productionOrigin };
    const titles = new Set<string>();
    const descriptions = new Set<string>();

    for (const route of INDEXABLE_PUBLIC_ROUTES) {
      const meta = buildPublicPageMetadata(route.key, prodEnv);
      expect(typeof meta.title).toBe('string');
      titles.add(String(meta.title));
      descriptions.add(String(meta.description));
      expect(meta.alternates?.canonical).toBe(`${SITE_CONFIG.productionOrigin}${route.path}`);
      expect(String(meta.alternates?.canonical)).not.toContain('apipd');
      expect(meta.robots).toEqual({ index: true, follow: true });
    }

    expect(titles.size).toBe(INDEXABLE_PUBLIC_ROUTES.length);
    expect(descriptions.size).toBe(INDEXABLE_PUBLIC_ROUTES.length);

    for (const key of ['contact', 'privacy', 'terms', 'legal'] as const) {
      expect(buildPublicPageMetadata(key, prodEnv).robots).toEqual({ index: false, follow: false });
    }

    expect(loginMetadata.robots).toEqual({ index: false, follow: false });
    expect(registerMetadata.robots).toEqual({ index: false, follow: false });
    expect(dashboardMetadata.robots).toEqual({ index: false, follow: false });
    expect(storefrontMetadata.robots).toEqual({ index: false, follow: false });
    expect(trackMetadata.robots).toEqual({ index: false, follow: false });
  });

  it('generates accurate sitemap and robots rules excluding private and deferred routes', () => {
    const entries = sitemap();
    const urls = entries.map((entry) => entry.url);
    expect(urls).toEqual([
      'https://printdesk.palnadu.dev/',
      'https://printdesk.palnadu.dev/features',
      'https://printdesk.palnadu.dev/how-it-works',
      'https://printdesk.palnadu.dev/about',
      'https://printdesk.palnadu.dev/faq',
    ]);
    for (const entry of entries) {
      expect(entry.lastModified).toBeUndefined();
      expect(entry.url).not.toMatch(
        /\/(login|register|dashboard|s\/|track\/|contact|privacy|terms|legal)/,
      );
    }

    const localRobots = robots();
    expect(localRobots.rules).toEqual([{ userAgent: '*', disallow: '/' }]);
  });

  it('produces valid JSON-LD without fabricated pricing, ratings, or contact claims', () => {
    const org = buildOrganizationJsonLd(SITE_CONFIG.productionOrigin);
    const app = buildSoftwareApplicationJsonLd(SITE_CONFIG.productionOrigin);
    const crumb = buildBreadcrumbJsonLd(SITE_CONFIG.productionOrigin, [
      { name: 'Home', path: PUBLIC_ROUTE_REGISTRY.home.path },
      { name: 'FAQ', path: PUBLIC_ROUTE_REGISTRY.faq.path },
    ]);
    const faq = buildFaqJsonLd(FAQ_ENTRIES);
    const howTo = buildHowToJsonLd(
      SITE_CONFIG.productionOrigin,
      'How PrintDesk works',
      'Five steps',
      WORKFLOW_STEPS,
    );

    expect(org).not.toHaveProperty('telephone');
    expect(org).not.toHaveProperty('email');
    expect(app).not.toHaveProperty('aggregateRating');
    expect(app).not.toHaveProperty('offers');
    expect(crumb.itemListElement).toHaveLength(2);
    expect(faq.mainEntity.length).toBeGreaterThanOrEqual(14);
    expect(howTo.step).toHaveLength(5);
  });

  it('renders marketing header, footer, and all public pages with single H1 and legal/contact footer links', () => {
    const headerHtml = renderToStaticMarkup(createElement(MarketingHeader));
    const footerHtml = renderToStaticMarkup(createElement(MarketingFooter));
    expect(headerHtml).toContain('/branding/header.svg');
    expect(headerHtml.match(/>Register Free</g)).toHaveLength(1);
    expect(footerHtml).toContain('/branding/logo.svg');
    expect(footerHtml).toContain('Powered by');
    expect(footerHtml).toContain('href="https://palnadu.dev"');
    expect(footerHtml).toContain('rel="noopener noreferrer"');
    expect(footerHtml).toContain('referrerPolicy="no-referrer"');
    expect(footerHtml).toContain('data-brand-footer="marketing"');
    expect(footerHtml).toContain('href="/contact"');
    expect(footerHtml).toContain('href="/legal"');
    expect(footerHtml).toContain('href="/privacy"');
    expect(footerHtml).toContain('href="/terms"');
    expect(footerHtml).toContain('href="/login"');
    expect(footerHtml).toContain('href="/register"');

    for (const PageComponent of [HomePage, FeaturesPage, HowItWorksPage, AboutPage, FaqPage]) {
      const html = renderToStaticMarkup(createElement(PageComponent));
      const h1Matches = html.match(/<h1\b/g) ?? [];
      expect(h1Matches).toHaveLength(1);
      expect(html).not.toMatch(/PDF merge|PDF split|editable PDF|Live now/i);
    }

    const homeHtml = renderToStaticMarkup(createElement(HomePage));
    expect(homeHtml).toContain('Scan. Send. Print.');
    expect(homeHtml).toContain('Why print shops switch to PrintDesk');
    expect(homeHtml).toContain('How an order moves from phone to printer');
    expect(homeHtml).toContain('Traditional counter vs PrintDesk');
    expect(homeHtml).toContain('Inside the workspace');
    expect(homeHtml).not.toMatch(
      /Shop setup|Counter workflow|Core architecture|Built-in protection|Estimate daily file-handling time saved/,
    );
  });
});
