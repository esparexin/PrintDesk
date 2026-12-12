import { AUTH_NAV_ROUTES } from '../../lib/site/navigation';
import { PUBLIC_ROUTE_REGISTRY } from '../../lib/seo/routes';
import { LinkButton } from '../ui/Button';
import { HeroWorkflowVisual } from './illustrations/HeroWorkflowVisual';

/**
 * Editorial two-column hero introducing PrintDesk without generic SaaS box clutter.
 */
export function HomeHeroSection() {
  return (
    <section className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)]">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-6 px-4 py-7 sm:px-6 sm:py-10 lg:grid-cols-12 lg:gap-10 lg:py-14">
        <div className="lg:col-span-6">
          <h1 className="text-3xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-5xl">
            Scan. Share. Print.
          </h1>
          <p className="mt-3 text-lg font-medium text-[var(--color-accent)] sm:text-xl">
            Printing made simple.
          </p>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-[var(--color-text-secondary)]">
            A simpler way for local print shops to receive documents, prepare photos and manage
            printing from one workspace.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <LinkButton href={AUTH_NAV_ROUTES.register} variant="primary">
              Register Your Shop Free
            </LinkButton>
            <LinkButton href={PUBLIC_ROUTE_REGISTRY.howItWorks.path} variant="secondary">
              See How It Works
            </LinkButton>
          </div>
        </div>

        <div className="lg:col-span-6">
          <HeroWorkflowVisual />
        </div>
      </div>
    </section>
  );
}
