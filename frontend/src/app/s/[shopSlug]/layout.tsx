import type { ReactNode } from 'react';
import { buildProtectedPageMetadata } from '../../../lib/seo/metadata';

export const metadata = buildProtectedPageMetadata(
  'Print Shop Counter — PrintDesk',
  'Verified PrintDesk shop storefront link.',
);

export default function PublicShopLayout({ children }: Readonly<{ children: ReactNode }>) {
  return children;
}
