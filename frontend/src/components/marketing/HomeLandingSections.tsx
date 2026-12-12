import Link from 'next/link';
import { PUBLIC_ROUTE_REGISTRY } from '../../lib/seo/routes';
import { HOME_FAQ_ENTRIES } from '../../lib/site/faq';
import { BENEFIT_GROUPS, FEATURE_CATEGORIES } from '../../lib/site/featuresData';
import { PRIVACY_CONTROLS, WORKFLOW_STEPS } from '../../lib/site/workflowData';
import { FaqAccordion } from './FaqAccordion';
import { FinalCtaSection } from './FinalCtaSection';
import { HomeBenefitsSection } from './HomeBenefitsSection';
import { HomeHeroSection } from './HomeHeroSection';
import { PrivacySection } from './PrivacySection';
import { WorkflowStepsSection } from './WorkflowStepsSection';
import { FeatureShowcaseVisuals } from './illustrations/FeatureShowcaseVisuals';

/**
 * Composes concise homepage sections linking cleanly to full dedicated SEO pages.
 */
export function HomeLandingSections() {
  return (
    <>
      <HomeHeroSection />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-9 px-4 py-8 sm:gap-12 sm:px-6 sm:py-12">
        <section className="flex flex-col gap-4">
          <div className="max-w-3xl">
            <h2 className="text-2xl font-semibold tracking-tight text-[var(--color-text-primary)]">
              What is PrintDesk?
            </h2>
            <p className="mt-2 text-base leading-relaxed text-[var(--color-text-secondary)]">
              PrintDesk is browser-based printing software for print shops, photocopy centers, and
              photo studios. Counter QR setup and staff access work for shop onboarding, while
              upcoming modules bring customer sharing, native PDF printing, photo sheet editing, and
              auto-cleanup.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURE_CATEGORIES.map((category) => (
              <div key={category.id} className="border-t border-[var(--color-border-subtle)] pt-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
                    {category.title}
                  </h3>
                  <span className="shrink-0 text-xs font-medium text-[var(--color-text-secondary)]">
                    {category.availability === 'core' ? 'Core' : 'Upcoming'}
                  </span>
                </div>
                <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                  {category.summary}
                </p>
              </div>
            ))}
          </div>

          <div>
            <Link
              href={PUBLIC_ROUTE_REGISTRY.features.path}
              className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--color-accent)] hover:underline"
            >
              Explore all features
            </Link>
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-[var(--color-text-primary)]">
              How PrintDesk works
            </h2>
            <Link
              href={PUBLIC_ROUTE_REGISTRY.howItWorks.path}
              className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--color-accent)] hover:underline"
            >
              See step-by-step guide
            </Link>
          </div>
          <WorkflowStepsSection steps={WORKFLOW_STEPS} compact />
          <FeatureShowcaseVisuals />
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="text-2xl font-semibold tracking-tight text-[var(--color-text-primary)]">
            Built for counters and customers
          </h2>
          <HomeBenefitsSection groups={BENEFIT_GROUPS} compact />
        </section>

        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-[var(--color-text-primary)]">
              Customer privacy model
            </h2>
            <Link
              href={PUBLIC_ROUTE_REGISTRY.about.path}
              className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--color-accent)] hover:underline"
            >
              View shop separation &amp; privacy
            </Link>
          </div>
          <PrivacySection controls={PRIVACY_CONTROLS} compact />
        </section>

        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-[var(--color-text-primary)]">
              Frequently asked questions
            </h2>
            <Link
              href={PUBLIC_ROUTE_REGISTRY.faq.path}
              className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--color-accent)] hover:underline"
            >
              View all FAQs
            </Link>
          </div>
          <FaqAccordion entries={HOME_FAQ_ENTRIES} />
        </section>

        <FinalCtaSection />
      </div>
    </>
  );
}
