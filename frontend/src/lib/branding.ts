/**
 * Authoritative local static branding asset paths, intrinsic dimensions, and attribution config.
 * Public delivery avoids exposing private S3 bucket credentials or requiring public S3 ACLs.
 */
export const BRANDING_ASSETS = {
  logoSvg: '/branding/logo.svg',
  headerSvg: '/branding/header.svg',
  markSvg: '/branding/mark.svg',
  faviconPng: '/branding/icon-32.png',
  appleTouchIconPng: '/branding/icon-180.png',
  socialIconPng: '/branding/icon-512.png',
  palnaduLogoPng: '/branding/palnadu-logo.png',
} as const;

export const BRANDING_METRICS = {
  header: { width: 529, height: 136, alt: 'PrintDesk' },
  logo: { width: 529, height: 136, alt: 'PrintDesk — Share securely. Edit. Print.' },
  mark: { width: 96, height: 96, alt: 'PrintDesk' },
  social: { width: 512, height: 512, alt: 'PrintDesk brand mark' },
  palnaduLogo: { width: 2000, height: 475, alt: 'Palnadu.dev' },
} as const;

export const BRANDING_ATTRIBUTION = {
  productName: 'PrintDesk',
  poweredByPrefix: 'Powered by',
  publisherName: 'Palnadu.dev',
  publisherUrl: 'https://palnadu.dev',
} as const;

export type BrandFooterVariant = 'marketing' | 'customer' | 'workspace';
