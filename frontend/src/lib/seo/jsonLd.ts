import { BRANDING_ASSETS } from '../branding';
import { SITE_CONFIG } from './config';

export interface BreadcrumbItem {
  name: string;
  path: string;
}

export interface FaqJsonLdItem {
  question: string;
  answer: string;
}

export interface HowToStepItem {
  title: string;
  description: string;
}

/**
 * Builds Organization JSON-LD using verified brand identity only (no fabricated address/contact).
 */
export function buildOrganizationJsonLd(origin: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_CONFIG.name,
    url: origin,
    logo: `${origin}${BRANDING_ASSETS.socialIconPng}`,
  };
}

/**
 * Builds WebSite JSON-LD anchoring PrintDesk brand and origin.
 */
export function buildWebSiteJsonLd(origin: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_CONFIG.name,
    url: origin,
    inLanguage: SITE_CONFIG.defaultLanguage,
  };
}

/**
 * Builds SoftwareApplication JSON-LD without fabricated pricing, offers, or review ratings.
 */
export function buildSoftwareApplicationJsonLd(origin: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: SITE_CONFIG.name,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web browser',
    description: SITE_CONFIG.corePurpose,
    url: origin,
  };
}

/**
 * Builds BreadcrumbList JSON-LD matching visible breadcrumb paths.
 */
export function buildBreadcrumbJsonLd(origin: string, items: readonly BreadcrumbItem[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: `${origin}${item.path}`,
    })),
  };
}

/**
 * Builds FAQPage JSON-LD matching visible FAQ question-and-answer items.
 */
export function buildFaqJsonLd(items: readonly FaqJsonLdItem[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };
}

/**
 * Builds HowTo JSON-LD describing the PrintDesk QR-to-print workflow.
 */
export function buildHowToJsonLd(
  origin: string,
  name: string,
  description: string,
  steps: readonly HowToStepItem[],
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name,
    description,
    url: `${origin}/how-it-works`,
    step: steps.map((step, index) => ({
      '@type': 'HowToStep',
      position: index + 1,
      name: step.title,
      text: step.description,
    })),
  };
}
