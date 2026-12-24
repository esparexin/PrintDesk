import Link from 'next/link';
import { PUBLIC_ROUTE_REGISTRY } from '../../lib/seo/routes';
import { WHY_PRINTDESK_ITEMS } from '../../lib/site/homepageData';
import { BeforeAfterSection } from './BeforeAfterSection';
import { HomeBenefitsSection } from './HomeBenefitsSection';
import { HomeHeroSection } from './HomeHeroSection';
import { InteractiveWorkflowSection } from './InteractiveWorkflowSection';
import { WorkspaceExperienceSection } from './WorkspaceExperienceSection';

/**
 * Streamlined, box-free homepage storytelling covering What, Why, How, Before vs After, and Workspace.
 */
export function HomeLandingSections() {
  return (
    <>
      <HomeHeroSection />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-7 sm:gap-12 sm:px-6 sm:py-10">
        <section className="flex flex-col gap-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-2xl">
              Why print shops switch to PrintDesk
            </h2>
            <Link
              href={PUBLIC_ROUTE_REGISTRY.features.path}
              className="inline-flex min-h-11 items-center text-xs font-medium text-[var(--color-accent)] hover:underline sm:text-sm"
            >
              Explore features →
            </Link>
          </div>
          <HomeBenefitsSection items={WHY_PRINTDESK_ITEMS} />
        </section>

        <InteractiveWorkflowSection />
        <BeforeAfterSection />
        <WorkspaceExperienceSection />
      </div>
    </>
  );
}
