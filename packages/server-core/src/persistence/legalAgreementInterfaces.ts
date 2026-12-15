import type { LegalDocumentKey, UserRole } from '@printdesk/contracts';

export interface LegalAgreementAcceptanceRecord {
  id: string;
  userId: string;
  shopId: string | null;
  role: UserRole;
  documentKey: LegalDocumentKey;
  version: string;
  contentHash: string;
  acceptedAt: Date;
}

export interface RecordLegalAgreementAcceptanceInput {
  userId: string;
  shopId: string | null;
  role: UserRole;
  documentKey: LegalDocumentKey;
  version: string;
  contentHash: string;
  acceptedAt: Date;
}

export interface LegalAgreementAcceptanceRepository {
  listByUserScope(userId: string, shopId: string | null): Promise<LegalAgreementAcceptanceRecord[]>;
  recordAcceptances(
    inputs: readonly RecordLegalAgreementAcceptanceInput[],
  ): Promise<LegalAgreementAcceptanceRecord[]>;
}
