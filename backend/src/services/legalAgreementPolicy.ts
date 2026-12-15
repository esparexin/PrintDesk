import {
  ROLE_REQUIRED_LEGAL_DOCUMENTS,
  type AcceptedLegalDocumentInput,
  type LegalAgreementAcceptanceDto,
  type LegalDocumentKey,
  type LegalDocumentRequirementDto,
  type UserRole,
} from '@printdesk/contracts';
import {
  createConflictError,
  hashOpaqueToken,
  type LegalAgreementAcceptanceRecord,
  type SiteLegalSettingsRecord,
} from '@printdesk/server-core';

const BASELINE_POLICY_TEXTS: Record<
  LegalDocumentKey,
  { title: string; summary: string; body: string }
> = {
  TERMS_AND_PRIVACY: {
    title: 'Terms, Privacy & Customer File Protection',
    summary:
      'Governs PrintDesk software usage, private temporary S3 storage, customer download consent, and local-only browser processing.',
    body: 'printdesk:baseline:terms-privacy:v1',
  },
  SHOP_OWNER_AGREEMENT: {
    title: 'Shop Owner Confidentiality & Accountability Agreement',
    summary:
      'Prohibits unauthorized downloads, screenshots, screen recording, external sharing, or AI uploads, and establishes owner supervision and indemnification.',
    body: 'printdesk:baseline:shop-owner:v1',
  },
  STAFF_CONFIDENTIALITY_AGREEMENT: {
    title: 'Staff & Operator Confidentiality Agreement',
    summary:
      'Binds each individual operator to customer document confidentiality, no unauthorized copying/screenshots/sharing, and incident reporting.',
    body: 'printdesk:baseline:staff-operator:v1',
  },
};

export function buildDocumentRequirements(
  role: UserRole,
  settings: SiteLegalSettingsRecord | null,
): LegalDocumentRequirementDto[] {
  const version = settings?.published
    ? (settings.policyVersion ?? settings.publishedAt?.toISOString() ?? '1.0')
    : 'baseline-1.0';

  return ROLE_REQUIRED_LEGAL_DOCUMENTS[role].map((key) => {
    const meta = BASELINE_POLICY_TEXTS[key];
    const sourceText = !settings?.published
      ? meta.body
      : key === 'TERMS_AND_PRIVACY'
        ? [
            settings.termsBody ?? '',
            settings.privacyPolicyBody ?? '',
            settings.customerFileProtectionBody ?? '',
          ].join('\n')
        : (settings.shopOperatorAgreementBody ?? meta.body);
    return {
      key,
      title: meta.title,
      summary: meta.summary,
      version,
      contentHash: hashOpaqueToken(`${key}:${version}:${sourceText}`),
      routePath: '/legal',
    };
  });
}

export function toAcceptanceDto(
  record: LegalAgreementAcceptanceRecord,
): LegalAgreementAcceptanceDto {
  return {
    id: record.id,
    userId: record.userId,
    shopId: record.shopId,
    role: record.role,
    documentKey: record.documentKey,
    version: record.version,
    contentHash: record.contentHash,
    acceptedAt: record.acceptedAt.toISOString(),
  };
}

export function validateSubmittedMatchesRequired(
  required: readonly LegalDocumentRequirementDto[],
  submitted: readonly AcceptedLegalDocumentInput[],
): LegalDocumentRequirementDto[] {
  const matched: LegalDocumentRequirementDto[] = [];
  for (const item of submitted) {
    const reqDoc = required.find((r) => r.key === item.key);
    if (!reqDoc) {
      throw createConflictError(`Agreement "${item.key}" is not applicable for this role`);
    }
    if (
      reqDoc.version !== item.version ||
      reqDoc.contentHash.toLowerCase() !== item.contentHash.toLowerCase()
    ) {
      throw createConflictError(
        'Agreement version changed before acceptance. Refresh and review the latest terms.',
      );
    }
    matched.push(reqDoc);
  }
  return matched;
}

export interface ActivateWithAgreementsInput<T> {
  userId: string;
  shopId: string | null;
  role: UserRole;
  acceptedDocuments?: readonly AcceptedLegalDocumentInput[] | undefined;
  activate: () => Promise<{ shopId: string; result: T }>;
}

/** Runs shop or membership activation through LegalAgreementService when configured. */
export async function runWithOptionalAgreements<T>(
  service:
    { activateWithAgreements<R>(input: ActivateWithAgreementsInput<R>): Promise<R> } | undefined,
  input: ActivateWithAgreementsInput<T>,
): Promise<T> {
  if (!service) return (await input.activate()).result;
  return service.activateWithAgreements(input);
}
