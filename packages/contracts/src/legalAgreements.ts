import { z } from 'zod';
import { UserRoleSchema, type UserRole } from './auth.js';

export const LEGAL_DOCUMENT_KEYS = [
  'TERMS_AND_PRIVACY',
  'SHOP_OWNER_AGREEMENT',
  'STAFF_CONFIDENTIALITY_AGREEMENT',
] as const;
export const LegalDocumentKeySchema = z.enum(LEGAL_DOCUMENT_KEYS);
export type LegalDocumentKey = z.infer<typeof LegalDocumentKeySchema>;

export const LEGAL_AGREEMENT_ROUTES = {
  status: '/api/v1/legal/agreements/status',
  accept: '/api/v1/legal/agreements/accept',
} as const;

export const ROLE_REQUIRED_LEGAL_DOCUMENTS: Record<UserRole, readonly LegalDocumentKey[]> = {
  OWNER: ['TERMS_AND_PRIVACY', 'SHOP_OWNER_AGREEMENT'],
  OPERATOR: ['TERMS_AND_PRIVACY', 'STAFF_CONFIDENTIALITY_AGREEMENT'],
};

export const AcceptedLegalDocumentInputSchema = z.object({
  key: LegalDocumentKeySchema,
  version: z.string().trim().min(1).max(40),
  contentHash: z
    .string()
    .trim()
    .regex(/^[a-f0-9]{64}$/i, 'Content hash must be a valid SHA-256 hex digest'),
});
export type AcceptedLegalDocumentInput = z.infer<typeof AcceptedLegalDocumentInputSchema>;

export const LegalDocumentRequirementDtoSchema = z.object({
  key: LegalDocumentKeySchema,
  title: z.string().min(1),
  summary: z.string().min(1),
  version: z.string().min(1),
  contentHash: z.string().regex(/^[a-f0-9]{64}$/i),
  routePath: z.string().min(1),
});
export type LegalDocumentRequirementDto = z.infer<typeof LegalDocumentRequirementDtoSchema>;

export const LegalAgreementAcceptanceDtoSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  shopId: z.string().min(1).nullable(),
  role: UserRoleSchema,
  documentKey: LegalDocumentKeySchema,
  version: z.string().min(1),
  contentHash: z.string().min(1),
  acceptedAt: z.iso.datetime(),
});
export type LegalAgreementAcceptanceDto = z.infer<typeof LegalAgreementAcceptanceDtoSchema>;

export const LegalAgreementStatusQuerySchema = z.object({
  shopId: z.string().trim().min(1).max(64).optional(),
  role: UserRoleSchema.optional(),
});
export type LegalAgreementStatusQuery = z.infer<typeof LegalAgreementStatusQuerySchema>;

export const LegalAgreementStatusResponseSchema = z.object({
  shopId: z.string().min(1).nullable(),
  role: UserRoleSchema,
  requiredDocuments: z.array(LegalDocumentRequirementDtoSchema),
  acceptances: z.array(LegalAgreementAcceptanceDtoSchema),
  missingKeys: z.array(LegalDocumentKeySchema),
  requiresAcceptance: z.boolean(),
});
export type LegalAgreementStatusResponse = z.infer<typeof LegalAgreementStatusResponseSchema>;

export const AcceptLegalAgreementsSchema = z.object({
  shopId: z.string().trim().min(1).max(64).nullable().optional(),
  role: UserRoleSchema,
  documents: z.array(AcceptedLegalDocumentInputSchema).min(1).max(10),
});
export type AcceptLegalAgreementsInput = z.infer<typeof AcceptLegalAgreementsSchema>;

/** Returns true when every required document key for the role has a matching version and hash. */
export function hasAcceptedRequiredDocuments(
  required: ReadonlyArray<Pick<LegalDocumentRequirementDto, 'key' | 'version' | 'contentHash'>>,
  acceptances: ReadonlyArray<{
    documentKey: LegalDocumentKey;
    version: string;
    contentHash: string;
  }>,
): boolean {
  return required.every((reqDoc) =>
    acceptances.some(
      (acc) =>
        acc.documentKey === reqDoc.key &&
        acc.version === reqDoc.version &&
        acc.contentHash.toLowerCase() === reqDoc.contentHash.toLowerCase(),
    ),
  );
}
