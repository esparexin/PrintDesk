import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { BRANDING_ASSETS } from '../lib/branding';
import './globals.css';

export const metadata: Metadata = {
  title: 'PrintDesk',
  description: 'Browser-based printing studio for local print shops',
  icons: {
    icon: [
      { url: BRANDING_ASSETS.markSvg, type: 'image/svg+xml' },
      { url: BRANDING_ASSETS.faviconPng, type: 'image/png', sizes: '32x32' },
    ],
    apple: [{ url: BRANDING_ASSETS.appleTouchIconPng, type: 'image/png', sizes: '180x180' }],
  },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
