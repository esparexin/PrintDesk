import { describe, expect, it } from 'vitest';
import {
  AcceptLegalAgreementsSchema,
  hasAcceptedRequiredDocuments,
  ROLE_REQUIRED_LEGAL_DOCUMENTS,
} from '../legalAgreements.js';

describe('legal agreements contracts', () => {
  it('defines role-specific required documents and validates SHA-256 hashes', () => {
    expect(ROLE_REQUIRED_LEGAL_DOCUMENTS.OWNER).toEqual([
      'TERMS_AND_PRIVACY',
      'SHOP_OWNER_AGREEMENT',
    ]);
    expect(ROLE_REQUIRED_LEGAL_DOCUMENTS.OPERATOR).toEqual([
      'TERMS_AND_PRIVACY',
      'STAFF_CONFIDENTIALITY_AGREEMENT',
    ]);

    const hashA = 'a'.repeat(64);
    const hashB = 'b'.repeat(64);
    const parsed = AcceptLegalAgreementsSchema.parse({
      role: 'OWNER',
      shopId: 'shop_1',
      documents: [{ key: 'TERMS_AND_PRIVACY', version: '2026.12.1', contentHash: hashA }],
    });
    expect(parsed.shopId).toBe('shop_1');

    expect(
      AcceptLegalAgreementsSchema.safeParse({
        role: 'OWNER',
        documents: [{ key: 'TERMS_AND_PRIVACY', version: '1.0', contentHash: 'short' }],
      }).success,
    ).toBe(false);

    expect(
      hasAcceptedRequiredDocuments(
        [
          { key: 'TERMS_AND_PRIVACY', version: '2026.12.1', contentHash: hashA },
          { key: 'SHOP_OWNER_AGREEMENT', version: '2026.12.1', contentHash: hashB },
        ],
        [
          { documentKey: 'TERMS_AND_PRIVACY', version: '2026.12.1', contentHash: hashA },
          { documentKey: 'SHOP_OWNER_AGREEMENT', version: '2026.12.1', contentHash: hashB },
        ],
      ),
    ).toBe(true);

    expect(
      hasAcceptedRequiredDocuments(
        [{ key: 'TERMS_AND_PRIVACY', version: '2026.12.2', contentHash: hashA }],
        [{ documentKey: 'TERMS_AND_PRIVACY', version: '2026.12.1', contentHash: hashA }],
      ),
    ).toBe(false);
  });
});
