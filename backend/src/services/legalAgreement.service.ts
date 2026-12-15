import {
  AcceptLegalAgreementsSchema,
  hasAcceptedRequiredDocuments,
  LegalAgreementStatusQuerySchema,
  type LegalAgreementStatusResponse,
  type LegalDocumentRequirementDto,
  type UserRole,
} from '@printdesk/contracts';
import {
  createForbiddenError,
  parseWithSchema,
  type LegalAgreementAcceptanceRepository,
  type SiteLegalSettingsRepository,
} from '@printdesk/server-core';
import type { AuthRepositories, ShopRepositories } from '../repositories/interfaces.js';
import {
  buildDocumentRequirements,
  toAcceptanceDto,
  validateSubmittedMatchesRequired,
  type ActivateWithAgreementsInput,
} from './legalAgreementPolicy.js';

export interface LegalAgreementServiceDeps {
  siteLegalRepos: SiteLegalSettingsRepository;
  acceptanceRepos: LegalAgreementAcceptanceRepository;
  shopRepos: Pick<ShopRepositories, 'findMembership' | 'listMembershipsForUser'>;
  authRepos: Pick<AuthRepositories, 'recordAudit'>;
  now?: () => Date;
}

export interface LegalAgreementService {
  getStatus(
    userId: string,
    rawQuery: unknown,
    fallbackRole?: UserRole,
  ): Promise<LegalAgreementStatusResponse>;
  acceptAgreements(userId: string, rawInput: unknown): Promise<LegalAgreementStatusResponse>;
  activateWithAgreements<T>(input: ActivateWithAgreementsInput<T>): Promise<T>;
  assertAcceptedForShop(userId: string, shopId: string, role: UserRole): Promise<void>;
}

/** Coordinates versioned, hashed, role- and shop-scoped legal agreement acceptance and enforcement. */
export function createLegalAgreementService(
  deps: LegalAgreementServiceDeps,
): LegalAgreementService {
  const now = deps.now ?? (() => new Date());

  async function persistMatchedAcceptances(
    userId: string,
    shopId: string | null,
    role: UserRole,
    matched: readonly LegalDocumentRequirementDto[],
  ) {
    if (matched.length === 0) return;
    await deps.acceptanceRepos.recordAcceptances(
      matched.map((doc) => ({
        userId,
        shopId,
        role,
        documentKey: doc.key,
        version: doc.version,
        contentHash: doc.contentHash,
        acceptedAt: now(),
      })),
    );
    await deps.authRepos.recordAudit({
      shopId,
      actorUserId: userId,
      actorRole: role,
      action: 'LEGAL_AGREEMENT_ACCEPTED',
      targetType: 'LEGAL_AGREEMENT',
      targetId: matched.map((d) => `${d.key}@${d.version}`).join(','),
    });
  }

  async function buildStatusResponse(
    userId: string,
    shopId: string | null,
    role: UserRole,
  ): Promise<LegalAgreementStatusResponse> {
    const [settings, acceptances] = await Promise.all([
      deps.siteLegalRepos.findDefault(),
      deps.acceptanceRepos.listByUserScope(userId, shopId),
    ]);
    const requiredDocuments = buildDocumentRequirements(role, settings);
    const roleAcceptances = acceptances.filter((a) => a.role === role);
    const missingKeys = requiredDocuments
      .filter((reqDoc) => !hasAcceptedRequiredDocuments([reqDoc], roleAcceptances))
      .map((reqDoc) => reqDoc.key);
    return {
      shopId,
      role,
      requiredDocuments,
      acceptances: roleAcceptances.map(toAcceptanceDto),
      missingKeys,
      requiresAcceptance: missingKeys.length > 0,
    };
  }

  return {
    async getStatus(userId, rawQuery, fallbackRole = 'OWNER') {
      const query = parseWithSchema(LegalAgreementStatusQuerySchema, rawQuery);
      let role: UserRole = query.role ?? fallbackRole;
      const shopId = query.shopId ?? null;
      if (shopId) {
        const membership = await deps.shopRepos.findMembership(shopId, userId);
        if (!membership || !membership.isActive) {
          throw createForbiddenError('Shop membership required');
        }
        role = membership.role;
      }
      return buildStatusResponse(userId, shopId, role);
    },

    async acceptAgreements(userId, rawInput) {
      const input = parseWithSchema(AcceptLegalAgreementsSchema, rawInput);
      const shopId = input.shopId ?? null;
      if (shopId) {
        const membership = await deps.shopRepos.findMembership(shopId, userId);
        if (!membership || !membership.isActive || membership.role !== input.role) {
          throw createForbiddenError('Active shop membership with matching role is required');
        }
      }
      const settings = await deps.siteLegalRepos.findDefault();
      const required = buildDocumentRequirements(input.role, settings);
      const matched = validateSubmittedMatchesRequired(required, input.documents);
      await persistMatchedAcceptances(userId, shopId, input.role, matched);
      return buildStatusResponse(userId, shopId, input.role);
    },

    async activateWithAgreements({ userId, shopId, role, acceptedDocuments, activate }) {
      const settings = await deps.siteLegalRepos.findDefault();
      const required = buildDocumentRequirements(role, settings);
      let matchedToRecord: LegalDocumentRequirementDto[] = [];
      if (acceptedDocuments && acceptedDocuments.length > 0) {
        const matched = validateSubmittedMatchesRequired(required, acceptedDocuments);
        if (
          hasAcceptedRequiredDocuments(
            required,
            matched.map((m) => ({
              documentKey: m.key,
              version: m.version,
              contentHash: m.contentHash,
            })),
          )
        ) {
          matchedToRecord = matched;
        }
      }
      if (matchedToRecord.length === 0) {
        const existing = shopId ? await deps.acceptanceRepos.listByUserScope(userId, shopId) : [];
        if (
          !hasAcceptedRequiredDocuments(
            required,
            existing.filter((a) => a.role === role),
          )
        ) {
          throw createForbiddenError(
            'Please review and accept the PrintDesk Terms, Privacy, and Confidentiality Agreement before continuing.',
          );
        }
      }
      const { shopId: activatedShopId, result } = await activate();
      await persistMatchedAcceptances(userId, activatedShopId, role, matchedToRecord);
      return result;
    },

    async assertAcceptedForShop(userId, shopId, role) {
      const status = await buildStatusResponse(userId, shopId, role);
      if (status.requiresAcceptance) {
        throw createForbiddenError(
          'Accept the current PrintDesk terms and confidentiality agreement before accessing customer files.',
        );
      }
    },
  };
}
