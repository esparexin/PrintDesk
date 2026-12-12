import { MarketingShell } from '../components/marketing/MarketingShell';
import { LinkButton } from '../components/ui/Button';
import { Panel } from '../components/ui/Panel';
import { PUBLIC_ROUTE_REGISTRY } from '../lib/seo/routes';

export default function NotFoundPage() {
  return (
    <MarketingShell>
      <div className="mx-auto max-w-lg py-8">
        <Panel className="flex flex-col gap-4 p-6 sm:p-8">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-text-primary)]">
            Page not found
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            The page you requested does not exist or may have moved. Explore PrintDesk features or
            return to the homepage.
          </p>
          <div className="flex flex-wrap gap-3">
            <LinkButton href={PUBLIC_ROUTE_REGISTRY.home.path} variant="primary">
              Go to homepage
            </LinkButton>
            <LinkButton href={PUBLIC_ROUTE_REGISTRY.features.path} variant="secondary">
              Explore features
            </LinkButton>
          </div>
        </Panel>
      </div>
    </MarketingShell>
  );
}
