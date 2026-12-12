import type { Request, Response } from 'express';
import { getAuthenticatedState } from '../middleware/auth.js';
import type { ShopService } from '../services/shop.service.js';
import { asyncHandler, readRouteParam } from './http.js';

/**
 * Creates Express controllers for shop registration, settings, memberships, and public lookup.
 */
export function createShopController(shopService: ShopService) {
  return {
    createShop: asyncHandler(async (req: Request, res: Response) => {
      const { user, session } = getAuthenticatedState(res);
      const shop = await shopService.createShop(user.id, req.body, session.id);
      res.status(201).json(shop);
    }),

    listMyShops: asyncHandler(async (_req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      const shops = await shopService.listMyShops(user.id);
      res.status(200).json(shops);
    }),

    getShopDetail: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      const shop = await shopService.getShopDetail(readRouteParam(req, 'shopId'), user.id);
      res.status(200).json(shop);
    }),

    updateShop: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      const shop = await shopService.updateShop(readRouteParam(req, 'shopId'), user.id, req.body);
      res.status(200).json(shop);
    }),

    addMember: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      const members = await shopService.addMember(readRouteParam(req, 'shopId'), user.id, req.body);
      res.status(200).json(members);
    }),

    removeMember: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      const members = await shopService.removeMember(
        readRouteParam(req, 'shopId'),
        user.id,
        readRouteParam(req, 'memberId'),
      );
      res.status(200).json(members);
    }),

    getPublicShop: asyncHandler(async (req: Request, res: Response) => {
      const shop = await shopService.getPublicShopBySlug(readRouteParam(req, 'shopSlug'));
      res.status(200).json(shop);
    }),
  };
}
