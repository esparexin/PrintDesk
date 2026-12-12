import type { ReactNode } from 'react';
import { buildProtectedPageMetadata } from '../../lib/seo/metadata';

export const metadata = buildProtectedPageMetadata(
  'Shop Workspace — PrintDesk',
  'Manage PrintDesk shop settings, QR poster downloads, and operator team access.',
);

export default function DashboardLayout({ children }: Readonly<{ children: ReactNode }>) {
  return children;
}
