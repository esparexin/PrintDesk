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
  const handleUserMutation = (
    mutate: (
      userId: string,
      actorId: string,
      body: unknown,
      role?: ReturnType<typeof resolveContextAdminRole>,
      access?: ReturnType<typeof getAuthenticatedState>['context']['platformAccess'],
    ) => Promise<unknown>,
  ) =>
    asyncHandler(async (req: Request, res: Response) => {
      const { user, context } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const updated = await mutate(
        readRouteParam(req, 'userId'),
        user.id,
        req.body,
        resolveContextAdminRole(context),
        context.platformAccess,
      );
      sendValidatedJson(res, 200, AdminUserRowDtoSchema, updated);
    });

  return {
    listUsers: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const payload = await adminService.listUsers(req.query);
      sendValidatedJson(res, 200, AdminUserListResponseSchema, payload);
    }),
    updateUserStatus: handleUserMutation((...args) => adminService.updateUserStatus(...args)),
    updateUserAdminRole: handleUserMutation((...args) => adminService.updateUserAdminRole(...args)),
  };
}
