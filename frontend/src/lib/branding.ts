/**
 * Authoritative local static branding asset paths and intrinsic dimensions.
 * Public delivery avoids exposing private S3 bucket credentials or requiring public S3 ACLs.
 */
export const BRANDING_ASSETS = {
  logoSvg: '/branding/logo.svg',
  headerSvg: '/branding/header.svg',
  markSvg: '/branding/mark.svg',
  faviconPng: '/branding/icon-32.png',
  appleTouchIconPng: '/branding/icon-180.png',
} as const;

export const BRANDING_METRICS = {
  header: { width: 529, height: 136, alt: 'PrintDesk' },
  logo: { width: 529, height: 136, alt: 'PrintDesk — Upload. Verify. Print.' },
  mark: { width: 96, height: 96, alt: 'PrintDesk' },
} as const;
