import type { ReactNode } from 'react';
import { buildProtectedPageMetadata } from '../../../lib/seo/metadata';

export const metadata = buildProtectedPageMetadata(
  'Super Admin Sign In — PrintDesk',
  'Verify your Super Admin email with a one-time code to access the PrintDesk platform console.',
);

export default function AdminLoginLayout({ children }: Readonly<{ children: ReactNode }>) {
  return children;
}
