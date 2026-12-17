import type { ReactNode } from 'react';
import { NetworkStatusBanner } from '../ui/NetworkStatusBanner';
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
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <MarketingHeader />
      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        <NetworkStatusBanner />
        {children}
      </main>
      <MarketingFooter />
    </div>
  );
}
