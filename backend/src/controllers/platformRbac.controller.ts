import type { Request, Response } from 'express';
import {
  AdminOwnerListResponseSchema,
  AdminOwnerRowDtoSchema,
  DeletePlatformRoleResponseSchema,
  PlatformRoleDtoSchema,
  PlatformRoleListResponseSchema,
  PlatformStaffDtoSchema,
  PlatformStaffListResponseSchema,
  RemovePlatformStaffResponseSchema,
} from '@printdesk/contracts';
import { getAuthenticatedState } from '../middleware/auth.js';
import type { PlatformOwnersService } from '../services/platformOwners.service.js';
import type { PlatformRbacService } from '../services/platformRbac.service.js';
import {
  applyPrivateNoStoreHeaders,
  asyncHandler,
  readRouteParam,
  sendValidatedJson,
} from './http.js';

/** Express handlers for custom Platform Roles, Platform Team RBAC, and Shop Owners directory. */
export function createPlatformRbacController(
  rbacService: PlatformRbacService,
  ownersService: PlatformOwnersService,
) {
  return {
    listOwners: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      sendValidatedJson(
        res,
        200,
        AdminOwnerListResponseSchema,
        await ownersService.listOwners(req.query),
      );
    }),

    updateOwnerStatus: asyncHandler(async (req: Request, res: Response) => {
      const { user, context } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const updated = await ownersService.updateOwnerStatus(
        readRouteParam(req, 'ownerUserId'),
        user.id,
        context.platformAccess,
        req.body,
      );
      sendValidatedJson(res, 200, AdminOwnerRowDtoSchema, updated);
    }),

    listRoles: asyncHandler(async (_req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      sendValidatedJson(res, 200, PlatformRoleListResponseSchema, await rbacService.listRoles());
    }),

    createRole: asyncHandler(async (req: Request, res: Response) => {
      const { user, context } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const created = await rbacService.createRole(user.id, context.platformAccess, req.body);
      sendValidatedJson(res, 201, PlatformRoleDtoSchema, created);
    }),

    updateRole: asyncHandler(async (req: Request, res: Response) => {
      const { user, context } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const updated = await rbacService.updateRole(
        readRouteParam(req, 'roleId'),
        user.id,
        context.platformAccess,
        req.body,
      );
      sendValidatedJson(res, 200, PlatformRoleDtoSchema, updated);
    }),

    deleteRole: asyncHandler(async (req: Request, res: Response) => {
      const { user, context } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const result = await rbacService.deleteRole(
        readRouteParam(req, 'roleId'),
        user.id,
        context.platformAccess,
      );
      sendValidatedJson(res, 200, DeletePlatformRoleResponseSchema, result);
    }),

    listStaff: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      sendValidatedJson(
        res,
        200,
        PlatformStaffListResponseSchema,
        await rbacService.listStaff(req.query),
      );
    }),

    onboardStaff: asyncHandler(async (req: Request, res: Response) => {
      const { user, context } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const created = await rbacService.onboardStaff(user.id, context.platformAccess, req.body);
      sendValidatedJson(res, 201, PlatformStaffDtoSchema, created);
    }),

    updateStaffRole: asyncHandler(async (req: Request, res: Response) => {
      const { user, context } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const updated = await rbacService.updateStaffRole(
        readRouteParam(req, 'staffId'),
        user.id,
        context.platformAccess,
        req.body,
      );
      sendValidatedJson(res, 200, PlatformStaffDtoSchema, updated);
    }),

    updateStaffStatus: asyncHandler(async (req: Request, res: Response) => {
      const { user, context } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const updated = await rbacService.updateStaffStatus(
        readRouteParam(req, 'staffId'),
        user.id,
        context.platformAccess,
        req.body,
      );
      sendValidatedJson(res, 200, PlatformStaffDtoSchema, updated);
    }),

    removeStaff: asyncHandler(async (req: Request, res: Response) => {
      const { user, context } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const result = await rbacService.removeStaff(
        readRouteParam(req, 'staffId'),
        user.id,
        context.platformAccess,
      );
      sendValidatedJson(res, 200, RemovePlatformStaffResponseSchema, result);
    }),
  };
}
