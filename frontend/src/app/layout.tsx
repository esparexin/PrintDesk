import { Plus_Jakarta_Sans } from 'next/font/google';
import type { Viewport } from 'next';
import type { ReactNode } from 'react';
import { getPublicFrontendEnv } from '../lib/env';
import { SITE_CONFIG } from '../lib/seo/config';
import { ROOT_LAYOUT_METADATA } from '../lib/seo/metadata';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-sans',
});

export const metadata = ROOT_LAYOUT_METADATA;

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

function resolveApiOrigin(): string | null {
  const apiBaseUrl = getPublicFrontendEnv().apiBaseUrl;
  if (!apiBaseUrl) return null;
  try {
    return new URL(apiBaseUrl).origin;
  } catch {
    return null;
  }
}

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const apiOrigin = resolveApiOrigin();

  return (
    <html lang={SITE_CONFIG.defaultLanguage} className={plusJakartaSans.variable}>
      {apiOrigin && (
        <head>
          <link rel="dns-prefetch" href={apiOrigin} />
          <link rel="preconnect" href={apiOrigin} crossOrigin="anonymous" />
        </head>
      )}
      <body>{children}</body>
    </html>
  );
}
