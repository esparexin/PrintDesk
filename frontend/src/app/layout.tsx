import { Plus_Jakarta_Sans } from 'next/font/google';
import type { Viewport } from 'next';
import type { ReactNode } from 'react';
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

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang={SITE_CONFIG.defaultLanguage} className={plusJakartaSans.variable}>
      <body>{children}</body>
    </html>
  );
}
