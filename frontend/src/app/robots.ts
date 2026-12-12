import type { MetadataRoute } from 'next';
import {
  isProductionIndexingAllowed,
  NON_INDEXABLE_ROUTE_PREFIXES,
  resolveCanonicalOrigin,
} from '../lib/seo/config';

export default function robots(): MetadataRoute.Robots {
  if (!isProductionIndexingAllowed()) {
    return {
      rules: [{ userAgent: '*', disallow: '/' }],
    };
  }

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [...NON_INDEXABLE_ROUTE_PREFIXES],
      },
    ],
    sitemap: `${resolveCanonicalOrigin()}/sitemap.xml`,
  };
}
