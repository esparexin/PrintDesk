import Link from 'next/link';
import { PUBLIC_ROUTE_REGISTRY } from '../../lib/seo/routes';
import { HOME_FAQ_ENTRIES } from '../../lib/site/faq';
import { BENEFIT_GROUPS, FEATURE_CATEGORIES } from '../../lib/site/featuresData';
import { PRIVACY_CONTROLS, WORKFLOW_STEPS } from '../../lib/site/workflowData';
import { FaqAccordion } from './FaqAccordion';
import { FeatureCatalog } from './FeatureCatalog';
import { FinalCtaSection } from './FinalCtaSection';
import { HomeBenefitsSection } from './HomeBenefitsSection';
import { HomeHeroSection } from './HomeHeroSection';
import { PrivacySection } from './PrivacySection';
import { WorkflowStepsSection } from './WorkflowStepsSection';
import { FeatureShowcaseVisuals } from './illustrations/FeatureShowcaseVisuals';

/**
 * Composes all approved homepage sections using authoritative site copy modules.
 */
export function HomeLandingSections() {
  return (
    <>
      <HomeHeroSection />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-14 px-4 py-12 sm:px-6 sm:py-16">
        <section className="max-w-3xl">
          <h2 className="text-2xl font-semibold tracking-tight text-[var(--color-text-primary)]">
            What is PrintDesk?
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[var(--color-text-secondary)]">
            PrintDesk is a browser-based printing platform built for print shops, photocopy centers,
            photo studios, and their customers. Shops can set up staff accounts and permanent
            counter QR links today, while upcoming workflows add customer file sharing, standard PDF
            printing, professional photo sheet editing, and automatic cleanup into one workspace.
          </p>
        </section>

        <section className="flex flex-col gap-5">
          <h2 className="text-2xl font-semibold tracking-tight text-[var(--color-text-primary)]">
            How PrintDesk works
          </h2>
          <WorkflowStepsSection steps={WORKFLOW_STEPS} />
          <FeatureShowcaseVisuals />
        </section>

        <section className="flex flex-col gap-6">
          <h2 className="text-2xl font-semibold tracking-tight text-[var(--color-text-primary)]">
            Platform capabilities
          </h2>
          <FeatureCatalog categories={FEATURE_CATEGORIES} />
        </section>

        <section className="flex flex-col gap-5">
          <h2 className="text-2xl font-semibold tracking-tight text-[var(--color-text-primary)]">
            Built for counters and customers
          </h2>
          <HomeBenefitsSection groups={BENEFIT_GROUPS} />
        </section>

        <section className="flex flex-col gap-5">
          <h2 className="text-2xl font-semibold tracking-tight text-[var(--color-text-primary)]">
            Customer privacy model
          </h2>
          <PrivacySection controls={PRIVACY_CONTROLS} />
        </section>

        <section className="flex flex-col gap-5">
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
