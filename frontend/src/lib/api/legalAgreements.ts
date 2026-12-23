import {
  LEGAL_AGREEMENT_ROUTES,
  LegalAgreementStatusResponseSchema,
  type AcceptLegalAgreementsInput,
  type LegalAgreementStatusQuery,
  type LegalAgreementStatusResponse,
} from '@printdesk/contracts';
import { apiRequest } from '../apiClient';

/** Fetches current required agreement documents and acceptance status for a role/shop scope. */
export function getLegalAgreementStatus(
  query: LegalAgreementStatusQuery,
  options?: { signal?: AbortSignal },
): Promise<LegalAgreementStatusResponse> {
  const params = new URLSearchParams();
  if (query.shopId) params.set('shopId', query.shopId);
  if (query.role) params.set('role', query.role);
  const qs = params.toString();
  const path = qs ? `${LEGAL_AGREEMENT_ROUTES.status}?${qs}` : LEGAL_AGREEMENT_ROUTES.status;
  return apiRequest<LegalAgreementStatusResponse>(path, {
    responseSchema: LegalAgreementStatusResponseSchema,
    signal: options?.signal,
    dedupe: true,
    dedupeContext: path,
  });
}

/** Records explicit affirmative acceptance of versioned PrintDesk agreements. */
export function acceptLegalAgreements(
  input: AcceptLegalAgreementsInput,
): Promise<LegalAgreementStatusResponse> {
  return apiRequest<LegalAgreementStatusResponse>(LEGAL_AGREEMENT_ROUTES.accept, {
    method: 'POST',
    body: input,
    responseSchema: LegalAgreementStatusResponseSchema,
  });
}
