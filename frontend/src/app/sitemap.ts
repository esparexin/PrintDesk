import type { MetadataRoute } from 'next';
import { resolveCanonicalOrigin } from '../lib/seo/config';
import { INDEXABLE_PUBLIC_ROUTES } from '../lib/seo/routes';

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = resolveCanonicalOrigin();
  return INDEXABLE_PUBLIC_ROUTES.map((route) => ({
    url: `${origin}${route.path}`,
  }));
}
