import type { ReactNode } from 'react';
import { buildProtectedPageMetadata } from '../../../lib/seo/metadata';

export const metadata = buildProtectedPageMetadata(
  'Print Request Status — PrintDesk',
  'Private PrintDesk customer order tracking status.',
);

export default function OrderTrackingLayout({ children }: Readonly<{ children: ReactNode }>) {
  return children;
}
