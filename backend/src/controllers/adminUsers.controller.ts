import type { Request, Response } from 'express';
import { AdminUserListResponseSchema, AdminUserRowDtoSchema } from '@printdesk/contracts';
import { getAuthenticatedState, resolveContextAdminRole } from '../middleware/auth.js';
import type { AdminService } from '../services/admin.service.js';
import {
  applyPrivateNoStoreHeaders,
  asyncHandler,
  readRouteParam,
  sendValidatedJson,
} from './http.js';

/**
 * Express handlers for Super Admin user directory, account suspension, and admin RBAC assignment.
 */
export function createAdminUsersController(adminService: AdminService) {
  return {
    listUsers: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const payload = await adminService.listUsers(req.query);
      sendValidatedJson(res, 200, AdminUserListResponseSchema, payload);
    }),

    updateUserStatus: asyncHandler(async (req: Request, res: Response) => {
      const { user, context } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const updated = await adminService.updateUserStatus(
        readRouteParam(req, 'userId'),
        user.id,
        req.body,
        resolveContextAdminRole(context),
      );
      sendValidatedJson(res, 200, AdminUserRowDtoSchema, updated);
    }),

    updateUserAdminRole: asyncHandler(async (req: Request, res: Response) => {
      const { user, context } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const updated = await adminService.updateUserAdminRole(
        readRouteParam(req, 'userId'),
        user.id,
        req.body,
        resolveContextAdminRole(context),
      );
      sendValidatedJson(res, 200, AdminUserRowDtoSchema, updated);
    }),
  };
}
