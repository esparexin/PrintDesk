import type { ReactNode } from 'react';
import { buildProtectedPageMetadata } from '../../lib/seo/metadata';

export const metadata = buildProtectedPageMetadata(
  'Register Print Shop Free — PrintDesk',
  'Verify your email to set up a PrintDesk shop workspace and permanent counter QR code.',
);

export default function RegisterLayout({ children }: Readonly<{ children: ReactNode }>) {
  return children;
}
