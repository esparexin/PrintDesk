import type {
  AdminSiteLegalDto,
  PublicSiteLegalDto,
  UpdateSiteLegalSettingsInput,
} from '@printdesk/contracts';
import { BRANDING_ATTRIBUTION } from '../branding';
import {
  STARTER_CUSTOMER_FILE_PROTECTION_BODY,
  STARTER_PRIVACY_POLICY,
  STARTER_SHOP_OPERATOR_AGREEMENT_BODY,
  STARTER_TELUGU_SUMMARY_BODY,
  STARTER_TERMS_BODY,
} from './siteLegalTemplates';

export type SiteLegalStringFieldKey = Exclude<keyof UpdateSiteLegalSettingsInput, 'published'>;

export interface SiteLegalFieldMeta {
  id: string;
  key: SiteLegalStringFieldKey;
  label: string;
  placeholder: string;
  hint?: string;
  requiredWhenPublished?: boolean;
}

export const SITE_LEGAL_SHORT_FIELDS: readonly SiteLegalFieldMeta[] = [
  {
    id: 'site-legal-version',
    key: 'policyVersion',
    label: 'Policy version (optional)',
    placeholder: 'e.g. 2026.12.1',
  },
  {
    id: 'site-legal-email',
    key: 'supportEmail',
    label: 'Official support email',
    placeholder: 'e.g. support@yourdomain.com',
    requiredWhenPublished: true,
  },
  {
    id: 'site-legal-phone',
    key: 'supportPhone',
    label: 'Support phone (optional)',
    placeholder: 'e.g. +91 98765 43210',
  },
  {
    id: 'site-legal-hours',
    key: 'supportHours',
    label: 'Support hours (optional)',
    placeholder: 'e.g. Mon-Sat, 9:30 AM - 6:30 PM IST',
  },
  {
    id: 'site-legal-address',
    key: 'businessAddress',
    label: 'Business address / city (optional)',
    placeholder: 'e.g. Guntur, Andhra Pradesh, India',
  },
  {
    id: 'site-legal-entity',
    key: 'entityName',
    label: 'Operator / legal entity name',
    placeholder: 'e.g. Palnadu.dev',
    requiredWhenPublished: true,
  },
  {
    id: 'site-legal-jurisdiction',
    key: 'jurisdiction',
    label: 'Governing jurisdiction',
    placeholder: 'e.g. Andhra Pradesh, India',
    requiredWhenPublished: true,
  },
  {
    id: 'site-legal-grievance-name',
    key: 'grievanceOfficerName',
    label: 'Grievance Officer name',
    placeholder: 'Full name of resident Grievance Officer in India',
    requiredWhenPublished: true,
  },
  {
    id: 'site-legal-grievance-designation',
    key: 'grievanceOfficerDesignation',
    label: 'Grievance Officer designation (optional)',
    placeholder: 'e.g. Resident Grievance Officer',
  },
  {
    id: 'site-legal-grievance-email',
    key: 'grievanceOfficerEmail',
    label: 'Grievance Officer email',
    placeholder: 'e.g. grievance@yourdomain.com',
    requiredWhenPublished: true,
  },
  {
    id: 'site-legal-grievance-phone',
    key: 'grievanceOfficerPhone',
    label: 'Grievance Officer phone (optional)',
    placeholder: 'e.g. +91 98765 43210',
  },
  {
    id: 'site-legal-gst',
    key: 'gstNote',
    label: 'GST / tax disclosure note (optional)',
    placeholder: 'e.g. All listed prices are in INR.',
  },
];

export const SITE_LEGAL_TEXTAREA_FIELDS: readonly SiteLegalFieldMeta[] = [
  {
    id: 'site-legal-refund',
    key: 'refundPolicy',
    label: 'Subscription cancellation & refund policy (optional)',
    placeholder: 'State subscription cancellation and refund terms clearly.',
  },
  {
    id: 'site-legal-privacy',
    key: 'privacyPolicyBody',
    label: 'Privacy Policy content',
    placeholder: 'Separate paragraphs with a blank line.',
    requiredWhenPublished: true,
  },
  {
    id: 'site-legal-terms',
    key: 'termsBody',
    label: 'Terms & Conditions content',
    placeholder: 'Separate paragraphs with a blank line.',
    requiredWhenPublished: true,
  },
  {
    id: 'site-legal-file-protection',
    key: 'customerFileProtectionBody',
    label: 'Customer File Protection & Acceptable Use policy (optional)',
    placeholder: 'Separate paragraphs with a blank line.',
  },
  {
    id: 'site-legal-shop-agreement',
    key: 'shopOperatorAgreementBody',
    label: 'Shop Owner & Staff Confidentiality Agreement (optional)',
    placeholder: 'Separate paragraphs with a blank line.',
  },
  {
    id: 'site-legal-telugu-summary',
    key: 'teluguSummaryBody',
    label: 'Telugu Summary Notice (optional — English controlling)',
    placeholder: 'Provide Telugu summary for customer/shop clarity.',
  },
];

export const EMPTY_SITE_LEGAL_FORM = {
  published: false,
  ...Object.fromEntries(
    [...SITE_LEGAL_SHORT_FIELDS, ...SITE_LEGAL_TEXTAREA_FIELDS].map((field) => [field.key, null]),
  ),
} as UpdateSiteLegalSettingsInput;

/** Factual starter draft built from PrintDesk behavior; leaves owner-only contact/GST/refund/grievance fields blank. */
export const SITE_LEGAL_STARTER_DRAFT: Partial<Record<SiteLegalStringFieldKey, string>> = {
  entityName: BRANDING_ATTRIBUTION.publisherName,
  privacyPolicyBody: STARTER_PRIVACY_POLICY,
  termsBody: STARTER_TERMS_BODY,
  customerFileProtectionBody: STARTER_CUSTOMER_FILE_PROTECTION_BODY,
  shopOperatorAgreementBody: STARTER_SHOP_OPERATOR_AGREEMENT_BODY,
  teluguSummaryBody: STARTER_TELUGU_SUMMARY_BODY,
};

/** Maps persisted admin site-legal DTO into editable form state. */
export function toSiteLegalFormState(dto: AdminSiteLegalDto): UpdateSiteLegalSettingsInput {
  return {
    published: dto.published,
    policyVersion: dto.policyVersion,
    supportEmail: dto.supportEmail,
    supportPhone: dto.supportPhone,
    supportHours: dto.supportHours,
    businessAddress: dto.businessAddress,
    entityName: dto.entityName,
    jurisdiction: dto.jurisdiction,
    grievanceOfficerName: dto.grievanceOfficerName,
    grievanceOfficerDesignation: dto.grievanceOfficerDesignation,
    grievanceOfficerEmail: dto.grievanceOfficerEmail,
    grievanceOfficerPhone: dto.grievanceOfficerPhone,
    gstNote: dto.gstNote,
    refundPolicy: dto.refundPolicy,
    privacyPolicyBody: dto.privacyPolicyBody,
    termsBody: dto.termsBody,
    customerFileProtectionBody: dto.customerFileProtectionBody,
    shopOperatorAgreementBody: dto.shopOperatorAgreementBody,
    teluguSummaryBody: dto.teluguSummaryBody,
  };
}

/** Populates empty draft fields without overwriting admin-entered values or changing published state. */
export function mergeSiteLegalStarterDraft(
  current: UpdateSiteLegalSettingsInput,
): UpdateSiteLegalSettingsInput {
  const next = { ...current };
  for (const [key, starterValue] of Object.entries(SITE_LEGAL_STARTER_DRAFT) as Array<
    [SiteLegalStringFieldKey, string]
  >) {
    if (!next[key] || next[key].trim().length === 0) {
      next[key] = starterValue;
    }
  }
  return next;
}

export interface PublicContactRow {
  label: string;
  value: string;
  href?: string;
}

function buildContactRows(
  specs: ReadonlyArray<[string, string | null, boolean?]>,
): PublicContactRow[] {
  return specs.flatMap(([label, value, isEmail]) =>
    value ? [{ label, value, ...(isEmail ? { href: `mailto:${value}` } : {}) }] : [],
  );
}

/** Builds visible support and legal contact rows from published DTO without fabricating defaults. */
export function buildPublicContactRows(settings: PublicSiteLegalDto): PublicContactRow[] {
  return buildContactRows([
    ['Support email', settings.supportEmail, true],
    ['Phone', settings.supportPhone],
    ['Support hours', settings.supportHours],
    ['Business location', settings.businessAddress],
    ['Operator / Entity', settings.entityName],
    ['Jurisdiction', settings.jurisdiction],
  ]);
}

/** Builds published Grievance Officer rows without fabricating defaults. */
export function buildGrievanceOfficerRows(settings: PublicSiteLegalDto): PublicContactRow[] {
  return buildContactRows([
    ['Grievance Officer', settings.grievanceOfficerName],
    ['Designation', settings.grievanceOfficerDesignation],
    ['Grievance email', settings.grievanceOfficerEmail, true],
    ['Grievance phone', settings.grievanceOfficerPhone],
  ]);
}

/** Finds the DOM id of the first invalid site-legal field in visual order. */
export function findFirstInvalidSiteLegalFieldId(
  fieldErrors: Record<string, string>,
): string | null {
  for (const field of [...SITE_LEGAL_SHORT_FIELDS, ...SITE_LEGAL_TEXTAREA_FIELDS]) {
    if (fieldErrors[field.key]) return field.id;
  }
  return null;
}
