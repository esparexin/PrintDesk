import type { Request, Response } from 'express';
import {
  MembershipSummaryDtoSchema,
  PublicShopDtoSchema,
  ShopDetailDtoSchema,
  ShopMemberDtoSchema,
} from '@printdesk/contracts';
import { getAuthenticatedState } from '../middleware/auth.js';
import type { ShopService } from '../services/shop.service.js';
import { asyncHandler, readRouteParam, sendValidatedJson } from './http.js';

const MembershipListSchema = MembershipSummaryDtoSchema.array();
const ShopMemberListSchema = ShopMemberDtoSchema.array();

/**
 * Creates Express controllers for shop registration, settings, memberships, and public lookup.
 */
export function createShopController(shopService: ShopService) {
  return {
    createShop: asyncHandler(async (req: Request, res: Response) => {
      const { user, session } = getAuthenticatedState(res);
      const shop = await shopService.createShop(user.id, req.body, session.id);
      sendValidatedJson(res, 201, ShopDetailDtoSchema, shop);
    }),

    listMyShops: asyncHandler(async (_req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      const shops = await shopService.listMyShops(user.id);
      sendValidatedJson(res, 200, MembershipListSchema, shops);
    }),

    getShopDetail: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      const shop = await shopService.getShopDetail(readRouteParam(req, 'shopId'), user.id);
      sendValidatedJson(res, 200, ShopDetailDtoSchema, shop);
    }),

    updateShop: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      const shop = await shopService.updateShop(readRouteParam(req, 'shopId'), user.id, req.body);
      sendValidatedJson(res, 200, ShopDetailDtoSchema, shop);
    }),

    addMember: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      const members = await shopService.addMember(readRouteParam(req, 'shopId'), user.id, req.body);
      sendValidatedJson(res, 200, ShopMemberListSchema, members);
    }),

    removeMember: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      const members = await shopService.removeMember(
        readRouteParam(req, 'shopId'),
        user.id,
        readRouteParam(req, 'memberId'),
      );
      sendValidatedJson(res, 200, ShopMemberListSchema, members);
    }),

    getPublicShop: asyncHandler(async (req: Request, res: Response) => {
      const shop = await shopService.getPublicShopBySlug(readRouteParam(req, 'shopSlug'));
      sendValidatedJson(res, 200, PublicShopDtoSchema, shop);
    }),
  };
}
