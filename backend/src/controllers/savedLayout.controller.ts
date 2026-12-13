import type { Request, Response } from 'express';
import {
  SavedLayoutDetailDtoSchema,
  SavedLayoutListResponseSchema,
  SavedLayoutSummaryDtoSchema,
} from '@printdesk/contracts';
import { getAuthenticatedState } from '../middleware/auth.js';
import type { SavedLayoutService } from '../services/savedLayout.service.js';
import {
  applyPrivateNoStoreHeaders,
  asyncHandler,
  readRouteParam,
  sendValidatedJson,
  type ResponseSchema,
} from './http.js';

/**
 * Creates Express HTTP handlers for authenticated shop-scoped SavedLayout workflows.
 */
export function createSavedLayoutController(savedLayoutService: SavedLayoutService) {
  function onLayoutMutation<TResponse>(
    schema: ResponseSchema<TResponse>,
    exec: (
      shopId: string,
      orderId: string,
      layoutId: string,
      userId: string,
      body: unknown,
    ) => Promise<TResponse>,
  ) {
    return asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const { user } = getAuthenticatedState(res);
      const result = await exec(
        readRouteParam(req, 'shopId'),
        readRouteParam(req, 'orderId'),
        readRouteParam(req, 'layoutId'),
        user.id,
        req.body,
      );
      sendValidatedJson(res, 200, schema, result);
    });
  }

  return {
    listLayouts: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const result = await savedLayoutService.listLayouts(
        readRouteParam(req, 'shopId'),
        readRouteParam(req, 'orderId'),
      );
      sendValidatedJson(res, 200, SavedLayoutListResponseSchema, result);
    }),

    getLayout: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const detail = await savedLayoutService.getLayout(
        readRouteParam(req, 'shopId'),
        readRouteParam(req, 'orderId'),
        readRouteParam(req, 'layoutId'),
      );
      sendValidatedJson(res, 200, SavedLayoutDetailDtoSchema, detail);
    }),

    createLayout: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const { user } = getAuthenticatedState(res);
      const created = await savedLayoutService.createLayout(
        readRouteParam(req, 'shopId'),
        readRouteParam(req, 'orderId'),
        user.id,
        req.body,
      );
      sendValidatedJson(res, 201, SavedLayoutDetailDtoSchema, created);
    }),

    updateLayout: onLayoutMutation(
      SavedLayoutDetailDtoSchema,
      (shopId, orderId, layoutId, userId, body) =>
        savedLayoutService.updateLayout(shopId, orderId, layoutId, userId, body),
    ),

    updateLayoutStatus: onLayoutMutation(
      SavedLayoutSummaryDtoSchema,
      (shopId, orderId, layoutId, userId, body) =>
        savedLayoutService.updateLayoutStatus(shopId, orderId, layoutId, userId, body),
    ),

    deleteLayout: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      await savedLayoutService.deleteLayout(
        readRouteParam(req, 'shopId'),
        readRouteParam(req, 'orderId'),
        readRouteParam(req, 'layoutId'),
      );
      res.status(204).end();
    }),
  };
}
