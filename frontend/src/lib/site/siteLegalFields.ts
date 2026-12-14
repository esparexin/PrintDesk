import type { UpdateSiteLegalSettingsInput } from '@printdesk/contracts';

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
