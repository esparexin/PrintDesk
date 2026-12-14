import { getPublicFrontendEnv, type PublicFrontendEnv } from '../env';

/**
 * Authoritative product identity and production URL settings used by SEO, AEO, and GEO.
 */
export const SITE_CONFIG = {
  name: 'PrintDesk',
  tagline: 'Share securely. Edit. Print.',
  category: 'Browser-based printing management platform',
  intendedAudience: 'Print shops, photocopy centers, photo studios, and their customers',
  corePurpose:
    'Simplifying document sharing, print preparation, layout management, and shop administration.',
  productionOrigin: 'https://printdesk.palnadu.dev',
  backendProductionOrigin: 'https://apipd.palnadu.dev',
  defaultLanguage: 'en',
  defaultLocale: 'en_IN',
} as const;

export const NON_INDEXABLE_ROUTE_PREFIXES = [
  '/admin',
  '/login',
  '/register',
  '/dashboard',
  '/s/',
  '/track/',
  '/api/',
] as const;

/**
 * Resolves the canonical frontend origin without ever falling back to backend or preview domains.
 */
export function resolveCanonicalOrigin(env: PublicFrontendEnv = getPublicFrontendEnv()): string {
  return env.appUrl ? env.appUrl.replace(/\/+$/, '') : SITE_CONFIG.productionOrigin;
}

/**
 * Enables search engine indexing strictly on the canonical production deployment.
 */
export function isProductionIndexingAllowed(
  env: PublicFrontendEnv = getPublicFrontendEnv(),
): boolean {
  const configuredOrigin = env.appUrl?.replace(/\/+$/, '');
  return env.nodeEnv === 'production' && configuredOrigin === SITE_CONFIG.productionOrigin;
}
