import Link from 'next/link';
import { PUBLIC_ROUTE_REGISTRY } from '../../lib/seo/routes';
import { HOME_FAQ_ENTRIES } from '../../lib/site/faq';
import { BENEFIT_GROUPS } from '../../lib/site/featuresData';
import { PRIVACY_CONTROLS, WORKFLOW_STEPS } from '../../lib/site/workflowData';
import { FaqAccordion } from './FaqAccordion';
import { FinalCtaSection } from './FinalCtaSection';
import { HomeBenefitsSection } from './HomeBenefitsSection';
import { HomeHeroSection } from './HomeHeroSection';
import { PrivacySection } from './PrivacySection';
import { WorkflowStepsSection } from './WorkflowStepsSection';

/**
 * Composes focused editorial homepage sections without generic SaaS cards, pills, or label clutter.
 */
export function HomeLandingSections() {
  return (
    <>
      <HomeHeroSection />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-8 sm:gap-12 sm:px-6 sm:py-12">
        <section className="flex flex-col gap-3">
          <div className="max-w-3xl">
            <h2 className="text-2xl font-semibold tracking-tight text-[var(--color-text-primary)]">
              What is PrintDesk?
            </h2>
            <p className="mt-2 text-base leading-relaxed text-[var(--color-text-secondary)]">
              PrintDesk is browser-based printing software for print shops, photocopy centers, and
              photo studios—bringing together counter QR links, customer file sharing, native PDF
              printing, photo sheet editing, and automatic expiry in one workspace.
            </p>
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
        </section>

        <section className="flex flex-col gap-5">
          <h2 className="text-2xl font-semibold tracking-tight text-[var(--color-text-primary)]">
            Why print shops switch to PrintDesk
          </h2>
          <HomeBenefitsSection groups={BENEFIT_GROUPS} />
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
