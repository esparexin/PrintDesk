import type { ReactNode } from 'react';
import { MarketingFooter } from './MarketingFooter';
import { MarketingHeader } from './MarketingHeader';

export interface MarketingShellProps {
  children: ReactNode;
}

/**
 * Independent public marketing layout separating public site chrome from storefront and operator workspace.
 */
export function MarketingShell({ children }: MarketingShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-canvas)]">
      <MarketingHeader />
      <main className="flex-1">{children}</main>
      <MarketingFooter />
    </div>
  );
}
