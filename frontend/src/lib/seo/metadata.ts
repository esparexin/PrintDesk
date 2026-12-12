import type { Metadata } from 'next';
import { BRANDING_ASSETS, BRANDING_METRICS } from '../branding';
import type { PublicFrontendEnv } from '../env';
import { isProductionIndexingAllowed, resolveCanonicalOrigin, SITE_CONFIG } from './config';
import { PUBLIC_ROUTE_REGISTRY, type PublicRouteKey } from './routes';

export const NOINDEX_ROBOTS: NonNullable<Metadata['robots']> = {
  index: false,
  follow: false,
};

/**
 * Generates centralized Next.js Metadata for an indexable public route with canonical and OG tags.
 */
export function buildPublicPageMetadata(
  routeKey: PublicRouteKey,
  env?: PublicFrontendEnv,
): Metadata {
  const route = PUBLIC_ROUTE_REGISTRY[routeKey];
  const origin = resolveCanonicalOrigin(env);
  const canonicalUrl = `${origin}${route.path}`;
  const allowIndex = route.indexable && isProductionIndexingAllowed(env);

  return {
    title: route.title,
    description: route.description,
    metadataBase: new URL(origin),
    alternates: { canonical: canonicalUrl },
    robots: allowIndex ? { index: true, follow: true } : NOINDEX_ROBOTS,
    openGraph: {
      type: 'website',
      locale: SITE_CONFIG.defaultLocale,
      siteName: SITE_CONFIG.name,
      title: route.title,
      description: route.description,
      url: canonicalUrl,
      images: [
        {
          url: BRANDING_ASSETS.socialIconPng,
          width: BRANDING_METRICS.social.width,
          height: BRANDING_METRICS.social.height,
          alt: BRANDING_METRICS.social.alt,
        },
      ],
    },
    twitter: {
      card: 'summary',
      title: route.title,
      description: route.description,
      images: [BRANDING_ASSETS.socialIconPng],
    },
  };
}

/**
 * Generates non-indexable metadata for authentication, dashboard, and customer storefront routes.
 */
export function buildProtectedPageMetadata(title: string, description: string): Metadata {
  return {
    title,
    description,
    robots: NOINDEX_ROBOTS,
  };
}

/**
 * Root layout metadata centralizing defaults and official favicon / Apple touch icon links.
 */
export const ROOT_LAYOUT_METADATA: Metadata = {
  metadataBase: new URL(resolveCanonicalOrigin()),
  title: {
    default: `${SITE_CONFIG.name} — Browser-Based Printing Software`,
    template: '%s',
  },
  description: SITE_CONFIG.corePurpose,
  icons: {
    icon: [
      { url: BRANDING_ASSETS.markSvg, type: 'image/svg+xml' },
      { url: BRANDING_ASSETS.faviconPng, type: 'image/png', sizes: '32x32' },
    ],
    apple: [{ url: BRANDING_ASSETS.appleTouchIconPng, type: 'image/png', sizes: '180x180' }],
  },
};
