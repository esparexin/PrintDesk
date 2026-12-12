import type { Request, Response } from 'express';
import { getAuthenticatedState } from '../middleware/auth.js';
import type { SavedLayoutService } from '../services/savedLayout.service.js';
import { applyPrivateNoStoreHeaders, asyncHandler, readRouteParam } from './http.js';

/**
 * Creates Express HTTP handlers for authenticated shop-scoped SavedLayout workflows.
 */
export function createSavedLayoutController(savedLayoutService: SavedLayoutService) {
  function onLayoutMutation(
    exec: (
      shopId: string,
      orderId: string,
      layoutId: string,
      userId: string,
      body: unknown,
    ) => Promise<unknown>,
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
      res.status(200).json(result);
    });
  }

  return {
    listLayouts: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const result = await savedLayoutService.listLayouts(
        readRouteParam(req, 'shopId'),
        readRouteParam(req, 'orderId'),
      );
      res.status(200).json(result);
    }),

    getLayout: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const detail = await savedLayoutService.getLayout(
        readRouteParam(req, 'shopId'),
        readRouteParam(req, 'orderId'),
        readRouteParam(req, 'layoutId'),
      );
      res.status(200).json(detail);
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
      res.status(201).json(created);
    }),

    updateLayout: onLayoutMutation((shopId, orderId, layoutId, userId, body) =>
      savedLayoutService.updateLayout(shopId, orderId, layoutId, userId, body),
    ),

    updateLayoutStatus: onLayoutMutation((shopId, orderId, layoutId, userId, body) =>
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
