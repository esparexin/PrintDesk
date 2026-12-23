import {
  AdminOwnerListResponseSchema,
  AdminOwnerRowDtoSchema,
  DeletePlatformRoleResponseSchema,
  PLATFORM_RBAC_ROUTES,
  PlatformRoleDtoSchema,
  PlatformRoleListResponseSchema,
  PlatformStaffDtoSchema,
  PlatformStaffListResponseSchema,
  RemovePlatformStaffResponseSchema,
  type AdminOwnerListResponse,
  type AdminOwnerRowDto,
  type AdminOwnersQuery,
  type AdminUpdateOwnerStatusInput,
  type CreatePlatformRoleInput,
  type OnboardPlatformStaffInput,
  type PlatformRoleDto,
  type PlatformRoleListResponse,
  type PlatformStaffDto,
  type PlatformStaffListResponse,
  type PlatformStaffQuery,
  type UpdatePlatformRoleInput,
  type UpdatePlatformStaffRoleInput,
  type UpdatePlatformStaffStatusInput,
} from '@printdesk/contracts';
import { apiRequest, interpolateRoutePath } from '../apiClient';
import { buildAdminListPath } from './admin';

export function listAdminOwners(
  query?: Partial<AdminOwnersQuery>,
  options?: { signal?: AbortSignal },
): Promise<AdminOwnerListResponse> {
  return apiRequest<AdminOwnerListResponse>(
    buildAdminListPath(PLATFORM_RBAC_ROUTES.owners, query),
    {
      responseSchema: AdminOwnerListResponseSchema,
      signal: options?.signal,
    },
  );
}

export function updateAdminOwnerStatus(
  ownerUserId: string,
  input: AdminUpdateOwnerStatusInput,
): Promise<AdminOwnerRowDto> {
  return apiRequest<AdminOwnerRowDto>(
    interpolateRoutePath(PLATFORM_RBAC_ROUTES.ownerStatus, { ownerUserId }),
    { method: 'PATCH', body: input, responseSchema: AdminOwnerRowDtoSchema },
  );
}

export function listPlatformRoles(options?: {
  signal?: AbortSignal;
}): Promise<PlatformRoleListResponse> {
  return apiRequest<PlatformRoleListResponse>(PLATFORM_RBAC_ROUTES.platformRoles, {
    responseSchema: PlatformRoleListResponseSchema,
    signal: options?.signal,
  });
}

export function createPlatformRole(input: CreatePlatformRoleInput): Promise<PlatformRoleDto> {
  return apiRequest<PlatformRoleDto>(PLATFORM_RBAC_ROUTES.platformRoles, {
    method: 'POST',
    body: input,
    responseSchema: PlatformRoleDtoSchema,
  });
}

export function updatePlatformRole(
  roleId: string,
  input: UpdatePlatformRoleInput,
): Promise<PlatformRoleDto> {
  return apiRequest<PlatformRoleDto>(
    interpolateRoutePath(PLATFORM_RBAC_ROUTES.platformRoleById, { roleId }),
    { method: 'PATCH', body: input, responseSchema: PlatformRoleDtoSchema },
  );
}

export function deletePlatformRole(roleId: string): Promise<{ deleted: true; roleId: string }> {
  return apiRequest<{ deleted: true; roleId: string }>(
    interpolateRoutePath(PLATFORM_RBAC_ROUTES.platformRoleById, { roleId }),
    { method: 'DELETE', responseSchema: DeletePlatformRoleResponseSchema },
  );
}

export function listPlatformStaff(
  query?: Partial<PlatformStaffQuery>,
  options?: { signal?: AbortSignal },
): Promise<PlatformStaffListResponse> {
  return apiRequest<PlatformStaffListResponse>(
    buildAdminListPath(PLATFORM_RBAC_ROUTES.platformStaff, query),
    { responseSchema: PlatformStaffListResponseSchema, signal: options?.signal },
  );
}

export function onboardPlatformStaff(input: OnboardPlatformStaffInput): Promise<PlatformStaffDto> {
  return apiRequest<PlatformStaffDto>(PLATFORM_RBAC_ROUTES.platformStaff, {
    method: 'POST',
    body: input,
    responseSchema: PlatformStaffDtoSchema,
  });
}

export function updatePlatformStaffStatus(
  staffId: string,
  input: UpdatePlatformStaffStatusInput,
): Promise<PlatformStaffDto> {
  return apiRequest<PlatformStaffDto>(
    interpolateRoutePath(PLATFORM_RBAC_ROUTES.platformStaffStatus, { staffId }),
    { method: 'PATCH', body: input, responseSchema: PlatformStaffDtoSchema },
  );
}

export function updatePlatformStaffRole(
  staffId: string,
  input: UpdatePlatformStaffRoleInput,
): Promise<PlatformStaffDto> {
  return apiRequest<PlatformStaffDto>(
    interpolateRoutePath(PLATFORM_RBAC_ROUTES.platformStaffRole, { staffId }),
    { method: 'PATCH', body: input, responseSchema: PlatformStaffDtoSchema },
  );
}

export function removePlatformStaff(staffId: string): Promise<{ removed: true; staffId: string }> {
  return apiRequest<{ removed: true; staffId: string }>(
    interpolateRoutePath(PLATFORM_RBAC_ROUTES.platformStaffRemove, { staffId }),
    { method: 'DELETE', responseSchema: RemovePlatformStaffResponseSchema },
  );
}
