import { PublicPageLayout } from './PublicPageLayout';
import { PublicSiteLegalView } from './PublicSiteLegalView';
import { resolveCanonicalOrigin } from '../../lib/seo/config';
import { buildBreadcrumbJsonLd } from '../../lib/seo/jsonLd';
import { PUBLIC_ROUTE_REGISTRY } from '../../lib/seo/routes';

const SITE_LEGAL_PAGE_META: Record<
  'contact' | 'privacy' | 'terms',
  { label: string; path: string; heading: string; intro: string }
> = {
  contact: {
    label: 'Contact',
    path: PUBLIC_ROUTE_REGISTRY.contact.path,
    heading: 'Contact Support',
    intro: 'Reach PrintDesk platform support using the official channels published below.',
  },
  privacy: {
    label: 'Privacy Policy',
    path: PUBLIC_ROUTE_REGISTRY.privacy.path,
    heading: 'Privacy Policy',
    intro:
      'How PrintDesk handles customer uploads, shop operator accounts, and automatic file expiry.',
  },
  terms: {
    label: 'Terms & Conditions',
    path: PUBLIC_ROUTE_REGISTRY.terms.path,
    heading: 'Terms & Conditions',
    intro:
      'Platform service terms, shop operator responsibilities, and subscription billing terms.',
  },
};

export interface PublicSiteLegalPageProps {
  kind: 'contact' | 'privacy' | 'terms';
}

/** Shared server shell for admin-configured public Contact, Privacy Policy, and Terms routes. */
export function PublicSiteLegalPage({ kind }: PublicSiteLegalPageProps) {
  const origin = resolveCanonicalOrigin();
  const meta = SITE_LEGAL_PAGE_META[kind];
  const breadcrumbs = [
    { name: 'Home', path: PUBLIC_ROUTE_REGISTRY.home.path },
    { name: meta.label, path: meta.path },
  ];

  return (
    <PublicPageLayout
      breadcrumbs={breadcrumbs}
      heading={meta.heading}
      intro={meta.intro}
      jsonLd={buildBreadcrumbJsonLd(origin, breadcrumbs)}
    >
      <PublicSiteLegalView kind={kind} />
    </PublicPageLayout>
  );
}
