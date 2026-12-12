export type PublicRouteKey = 'home' | 'features' | 'howItWorks' | 'about' | 'faq';

export interface PublicRouteDefinition {
  key: PublicRouteKey;
  path: string;
  label: string;
  title: string;
  description: string;
  indexable: boolean;
}

/**
 * Authoritative registry of published public marketing routes.
 * Deferred pages (/contact, /privacy, /terms) are intentionally omitted until owner content is approved.
 */
export const PUBLIC_ROUTE_REGISTRY: Record<PublicRouteKey, PublicRouteDefinition> = {
  home: {
    key: 'home',
    path: '/',
    label: 'Home',
    title: 'PrintDesk — Browser-Based Printing Software for Local Print Shops',
    description:
      'Scan. Share. Print. Manage shop QR counter links, staff access, customer file sharing, standard PDF printing, advanced photo editing, and browser printing.',
    indexable: true,
  },
  features: {
    key: 'features',
    path: '/features',
    label: 'Features',
    title: 'Features — PrintDesk Shop Management, PDF Printing & Photo Editor',
    description:
      'Explore PrintDesk capabilities across counter QR management, customer document sharing, standard PDF preview and native printing, advanced photo editing, and file expiry.',
    indexable: true,
  },
  howItWorks: {
    key: 'howItWorks',
    path: '/how-it-works',
    label: 'How It Works',
    title: 'How PrintDesk Works — 5-Step QR to Browser Print Workflow',
    description:
      'See how customers scan a shop QR code to share PDFs and photos and how print shop operators print PDFs, edit photos, and auto-expire files.',
    indexable: true,
  },
  about: {
    key: 'about',
    path: '/about',
    label: 'About',
    title: 'About PrintDesk — Built for Print Shops, Xerox Centers & Photo Studios',
    description:
      'Learn what PrintDesk is, how browser printing helps local Indian print counters and photo studios, and how customer privacy controls are designed.',
    indexable: true,
  },
  faq: {
    key: 'faq',
    path: '/faq',
    label: 'FAQs',
    title: 'PrintDesk FAQs — QR Printing, Formats, Staff Access & Privacy',
    description:
      'Direct answers on shop registration, QR file sharing, standard PDF printing, advanced passport photo layouts, staff access, and automatic file expiry.',
    indexable: true,
  },
};

export const INDEXABLE_PUBLIC_ROUTES: readonly PublicRouteDefinition[] = Object.values(
  PUBLIC_ROUTE_REGISTRY,
).filter((route) => route.indexable);
