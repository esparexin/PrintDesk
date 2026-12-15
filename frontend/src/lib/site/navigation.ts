import { PUBLIC_ROUTE_REGISTRY } from '../seo/routes';

export interface NavLinkItem {
  label: string;
  href: string;
}

export interface FooterColumn {
  heading: string;
  links: readonly NavLinkItem[];
}

export const AUTH_NAV_ROUTES = {
  login: '/login',
  register: '/register',
  dashboard: '/dashboard',
  adminLogin: '/admin/login',
  admin: '/admin',
} as const;

export const PRIMARY_MARKETING_NAV: readonly NavLinkItem[] = [
  { label: PUBLIC_ROUTE_REGISTRY.home.label, href: PUBLIC_ROUTE_REGISTRY.home.path },
  { label: PUBLIC_ROUTE_REGISTRY.features.label, href: PUBLIC_ROUTE_REGISTRY.features.path },
  { label: PUBLIC_ROUTE_REGISTRY.howItWorks.label, href: PUBLIC_ROUTE_REGISTRY.howItWorks.path },
  { label: PUBLIC_ROUTE_REGISTRY.about.label, href: PUBLIC_ROUTE_REGISTRY.about.path },
  { label: PUBLIC_ROUTE_REGISTRY.faq.label, href: PUBLIC_ROUTE_REGISTRY.faq.path },
] as const;

/**
 * Centralized footer navigation including support and legal routes (/contact, /privacy, /terms).
 */
export const FOOTER_COLUMNS: readonly FooterColumn[] = [
  {
    heading: 'Product',
    links: [
      { label: 'Features', href: PUBLIC_ROUTE_REGISTRY.features.path },
      { label: 'How It Works', href: PUBLIC_ROUTE_REGISTRY.howItWorks.path },
    ],
  },
  {
    heading: 'Company',
    links: [
      { label: 'About PrintDesk', href: PUBLIC_ROUTE_REGISTRY.about.path },
      { label: 'Legal Centre', href: PUBLIC_ROUTE_REGISTRY.legal.path },
      { label: 'Privacy Policy', href: PUBLIC_ROUTE_REGISTRY.privacy.path },
      { label: 'Terms & Conditions', href: PUBLIC_ROUTE_REGISTRY.terms.path },
    ],
  },
  {
    heading: 'Support',
    links: [
      { label: 'FAQs', href: PUBLIC_ROUTE_REGISTRY.faq.path },
      { label: 'Contact Support', href: PUBLIC_ROUTE_REGISTRY.contact.path },
      { label: 'Login', href: AUTH_NAV_ROUTES.login },
      { label: 'Register Free', href: AUTH_NAV_ROUTES.register },
    ],
  },
] as const;
