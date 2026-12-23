import {
  AdminSiteLegalDtoSchema,
  PublicSiteLegalDtoSchema,
  SITE_LEGAL_ROUTES,
  type AdminSiteLegalDto,
  type PublicSiteLegalDto,
  type UpdateSiteLegalSettingsInput,
} from '@printdesk/contracts';
import { apiRequest } from '../apiClient';

export function getPublicSiteLegal(options?: {
  signal?: AbortSignal;
}): Promise<PublicSiteLegalDto> {
  return apiRequest<PublicSiteLegalDto>(SITE_LEGAL_ROUTES.public, {
    responseSchema: PublicSiteLegalDtoSchema,
    signal: options?.signal,
    dedupe: true,
  });
}

export function getAdminSiteLegal(options?: { signal?: AbortSignal }): Promise<AdminSiteLegalDto> {
  return apiRequest<AdminSiteLegalDto>(SITE_LEGAL_ROUTES.admin, {
    responseSchema: AdminSiteLegalDtoSchema,
    signal: options?.signal,
    dedupe: false,
  });
}

export function updateAdminSiteLegal(
  input: UpdateSiteLegalSettingsInput,
): Promise<AdminSiteLegalDto> {
  return apiRequest<AdminSiteLegalDto>(SITE_LEGAL_ROUTES.admin, {
    method: 'PUT',
    body: input,
    responseSchema: AdminSiteLegalDtoSchema,
  });
}
