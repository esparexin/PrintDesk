import type { ReactNode } from 'react';
import { buildProtectedPageMetadata } from '../../lib/seo/metadata';

export const metadata = buildProtectedPageMetadata(
  'Operator Sign In — PrintDesk',
  'Verify your work email with a one-time code to access PrintDesk.',
);

export default function LoginLayout({ children }: Readonly<{ children: ReactNode }>) {
  return children;
}
