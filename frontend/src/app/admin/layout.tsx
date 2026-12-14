import type { ReactNode } from 'react';
import { buildProtectedPageMetadata } from '../../lib/seo/metadata';

export const metadata = buildProtectedPageMetadata(
  'Super Admin Console — PrintDesk',
  'Manage registered shops, subscription plans, owner quotas, and platform activity.',
);

export default function AdminConsoleLayout({ children }: Readonly<{ children: ReactNode }>) {
  return children;
}
