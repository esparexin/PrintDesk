'use client';

import { PUBLIC_ROUTE_REGISTRY } from '../../lib/seo/routes';
import { LinkButton } from '../ui/Button';
import { Panel } from '../ui/Panel';

/** Operator workspace Help & Support quick links panel. */
export function HelpSupportSection() {
  return (
    <Panel className="flex flex-col gap-3">
      <h1 className="text-lg font-semibold text-[var(--color-text-primary)]">Help &amp; Support</h1>
      <p className="text-sm text-[var(--color-text-secondary)]">
        Access PrintDesk FAQs, support contact channels, and platform policies.
      </p>
      <div className="flex flex-wrap gap-2">
        <LinkButton href={PUBLIC_ROUTE_REGISTRY.contact.path} variant="secondary" size="sm">
          Contact Support
        </LinkButton>
        <LinkButton href={PUBLIC_ROUTE_REGISTRY.faq.path} variant="secondary" size="sm">
          FAQs
        </LinkButton>
        <LinkButton href={PUBLIC_ROUTE_REGISTRY.privacy.path} variant="secondary" size="sm">
          Privacy Policy
        </LinkButton>
        <LinkButton href={PUBLIC_ROUTE_REGISTRY.terms.path} variant="secondary" size="sm">
          Terms &amp; Conditions
        </LinkButton>
      </div>
    </Panel>
  );
}
