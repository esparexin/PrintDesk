import type {
  AdminSiteLegalDto,
  PublicSiteLegalDto,
  UpdateSiteLegalSettingsInput,
} from '@printdesk/contracts';
import { BRANDING_ATTRIBUTION } from '../branding';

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
];

export const EMPTY_SITE_LEGAL_FORM = {
  published: false,
  ...Object.fromEntries(
    [...SITE_LEGAL_SHORT_FIELDS, ...SITE_LEGAL_TEXTAREA_FIELDS].map((field) => [field.key, null]),
  ),
} as UpdateSiteLegalSettingsInput;

const STARTER_PRIVACY_POLICY = [
  '1. Account & Authentication Data: Shop owners, staff operators, and platform administrators sign in using email OTP authentication. PrintDesk stores account name, email address, shop membership role, session records, and security/billing audit events needed to operate the service.',
  '2. Customer Uploads & Storage: Documents and images uploaded through a shop upload link (/s/{shopSlug}) are validated for supported file types and structure, then stored privately for the designated shop order. When the browser photo editor is used, working images are held in temporary memory only and are not saved in browser persistent storage.',
  '3. Automatic Retention & Expiry: Every customer order has an immutable expiry window configured by the shop. Printing, previewing, or editing does not extend expiry. After expiry, customer access closes and uploaded/generated objects are queued for verified storage deletion.',
  '4. Customer Download Consent: Staff members may download original uploaded files only when the customer explicitly enables the optional download consent checkbox on upload or on the private order tracking page (/track/{token}). Customers can revoke consent before expiry, though files already downloaded or printed on a shop device remain outside PrintDesk automatic deletion.',
  '5. Payments & Billing Records: Subscription checkouts are processed via Razorpay or manually verified billing submissions. PrintDesk retains invoice, payment status, and receipt records for accounting and subscription entitlement.',
].join('\n\n');

const STARTER_TERMS_BODY = [
  '1. Service Scope: PrintDesk provides browser-based workflow software helping print shops, photocopy centers, and photo studios receive customer files, prepare layouts, and print documents or photos. Each participating shop independently controls its physical printing counter and staff access.',
  '2. Owner Accounts & Subscriptions: Subscriptions attach per shop owner account with a 30-day free trial from first shop activation, followed by monthly or yearly plans configured on the platform. If a subscription expires, new customer order submissions are paused while existing in-progress orders can still be completed before their expiry.',
  '3. Acceptable Uploads & Validation: Users and shops must only upload documents or photos they are authorized to print. Executables, scripts, archives, oversized files, and mismatched or malformed files are rejected during validation. Format validation does not replace device antivirus protection.',
  '4. Branding & Output Integrity: PrintDesk platform attribution applies to application interfaces only and is never added to customer uploaded files, printed documents, exported PDFs, or photo prints.',
  '5. Updates & Governing Terms: Please review the Contact Details, Jurisdiction, GST/Tax Note, and Cancellation & Refund Policy fields above with your final business details before publishing these pages.',
].join('\n\n');

/** Factual starter draft built from PrintDesk behavior; leaves owner-only contact/GST/refund fields blank. */
export const SITE_LEGAL_STARTER_DRAFT: Partial<Record<SiteLegalStringFieldKey, string>> = {
  entityName: BRANDING_ATTRIBUTION.publisherName,
  privacyPolicyBody: STARTER_PRIVACY_POLICY,
  termsBody: STARTER_TERMS_BODY,
};

/** Maps persisted admin site-legal DTO into editable form state. */
export function toSiteLegalFormState(dto: AdminSiteLegalDto): UpdateSiteLegalSettingsInput {
  return {
    published: dto.published,
    supportEmail: dto.supportEmail,
    supportPhone: dto.supportPhone,
    supportHours: dto.supportHours,
    businessAddress: dto.businessAddress,
    entityName: dto.entityName,
    jurisdiction: dto.jurisdiction,
    gstNote: dto.gstNote,
    refundPolicy: dto.refundPolicy,
    privacyPolicyBody: dto.privacyPolicyBody,
    termsBody: dto.termsBody,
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

/** Builds visible support and legal contact rows from published DTO without fabricating defaults. */
export function buildPublicContactRows(settings: PublicSiteLegalDto): PublicContactRow[] {
  const candidates: Array<PublicContactRow | null> = [
    settings.supportEmail
      ? {
          label: 'Support email',
          value: settings.supportEmail,
          href: `mailto:${settings.supportEmail}`,
        }
      : null,
    settings.supportPhone ? { label: 'Phone', value: settings.supportPhone } : null,
    settings.supportHours ? { label: 'Support hours', value: settings.supportHours } : null,
    settings.businessAddress
      ? { label: 'Business location', value: settings.businessAddress }
      : null,
    settings.entityName ? { label: 'Operator / Entity', value: settings.entityName } : null,
    settings.jurisdiction ? { label: 'Jurisdiction', value: settings.jurisdiction } : null,
  ];
  return candidates.filter((row): row is PublicContactRow => row !== null);
}
