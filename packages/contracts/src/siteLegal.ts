import { z } from 'zod';
import { EmailSchema } from './auth.js';

export const SITE_LEGAL_ROUTES = {
  public: '/api/v1/public/site-legal',
  admin: '/api/v1/admin/site-legal',
} as const;

function optionalTrimmed(maxLength: number, minLength = 1) {
  return z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
    z.string().trim().min(minLength).max(maxLength).nullable(),
  );
}

const optionalEmail = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
  EmailSchema.nullable(),
);

const SiteLegalBaseFields = {
  published: z.boolean(),
  policyVersion: optionalTrimmed(40),
  supportEmail: optionalEmail,
  supportPhone: optionalTrimmed(30, 5),
  supportHours: optionalTrimmed(120),
  businessAddress: optionalTrimmed(240),
  entityName: optionalTrimmed(120),
  jurisdiction: optionalTrimmed(120),
  grievanceOfficerName: optionalTrimmed(120),
  grievanceOfficerDesignation: optionalTrimmed(120),
  grievanceOfficerEmail: optionalEmail,
  grievanceOfficerPhone: optionalTrimmed(30, 5),
  gstNote: optionalTrimmed(300),
  refundPolicy: optionalTrimmed(2000),
  privacyPolicyBody: optionalTrimmed(32_000),
  termsBody: optionalTrimmed(32_000),
  customerFileProtectionBody: optionalTrimmed(32_000),
  shopOperatorAgreementBody: optionalTrimmed(32_000),
  teluguSummaryBody: optionalTrimmed(16_000),
};

const REQUIRED_WHEN_PUBLISHED: Array<[keyof typeof SiteLegalBaseFields, string]> = [
  ['supportEmail', 'Support email is required before publishing public contact/legal pages'],
  ['entityName', 'Operator or legal entity name is required before publishing'],
  ['jurisdiction', 'Governing jurisdiction is required before publishing'],
  ['grievanceOfficerName', 'Grievance Officer name is required before publishing'],
  ['grievanceOfficerEmail', 'Grievance Officer email is required before publishing'],
  ['privacyPolicyBody', 'Privacy Policy content is required before publishing'],
  ['termsBody', 'Terms & Conditions content is required before publishing'],
];

export const UpdateSiteLegalSettingsSchema = z
  .object(SiteLegalBaseFields)
  .superRefine((value, ctx) => {
    if (!value.published) return;
    for (const [field, message] of REQUIRED_WHEN_PUBLISHED) {
      if (!value[field]) {
        ctx.addIssue({ code: 'custom', path: [field], message });
      }
    }
  });
export type UpdateSiteLegalSettingsInput = z.infer<typeof UpdateSiteLegalSettingsSchema>;

export const PublicSiteLegalDtoSchema = z.object({
  ...SiteLegalBaseFields,
  updatedAt: z.iso.datetime().nullable(),
});
export type PublicSiteLegalDto = z.infer<typeof PublicSiteLegalDtoSchema>;

export const AdminSiteLegalDtoSchema = z.object({
  ...SiteLegalBaseFields,
  publishedAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime().nullable(),
});
export type AdminSiteLegalDto = z.infer<typeof AdminSiteLegalDtoSchema>;
