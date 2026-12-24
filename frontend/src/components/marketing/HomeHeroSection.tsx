import { PUBLIC_ROUTE_REGISTRY } from '../../lib/seo/routes';
import { AUTH_NAV_ROUTES } from '../../lib/site/navigation';
import { LinkButton } from '../ui/Button';
import { HeroWorkflowSlider } from './HeroWorkflowSlider';

/**
 * Compact editorial hero introducing PrintDesk with a swipeable QR-to-counter workflow showcase.
 */
export function HomeHeroSection() {
  return (
    <section className="border-b border-[var(--color-border-subtle)] bg-[var(--color-canvas)]">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-6">
          <h1 className="text-3xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-4xl">
            Scan. Send. Print.
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--color-text-secondary)] sm:text-base">
            Customers scan your counter QR and upload PDFs or photos right from their phone—no
            WhatsApp number sharing, private auto-expiring files, organized print queue.
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <LinkButton href={AUTH_NAV_ROUTES.register} variant="primary">
              Register Your Shop Free
            </LinkButton>
            <LinkButton href={PUBLIC_ROUTE_REGISTRY.howItWorks.path} variant="secondary">
              See How It Works
            </LinkButton>
          </div>
        </div>

        <div className="min-w-0 lg:col-span-6">
          <HeroWorkflowSlider />
        </div>
      </div>
    </section>
  );
}
