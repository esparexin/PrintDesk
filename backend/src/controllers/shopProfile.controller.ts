import type { Request, Response } from 'express';
import { InitShopLogoUploadResponseSchema, ShopDetailDtoSchema } from '@printdesk/contracts';
import { getAuthenticatedState } from '../middleware/auth.js';
import type { ShopService } from '../services/shop.service.js';
import {
  applyPrivateNoStoreHeaders,
  asyncHandler,
  readRouteParam,
  sendPublicBrandingStream,
  sendValidatedJson,
} from './http.js';

/** Express handlers for shop business profile, address, and branding logo lifecycle. */
export function createShopProfileController(shopService: ShopService) {
  return {
    updateProfile: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const shop = await shopService.updateShopProfile(
        readRouteParam(req, 'shopId'),
        user.id,
        req.body,
      );
      sendValidatedJson(res, 200, ShopDetailDtoSchema, shop);
    }),

    initLogoUpload: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const grant = await shopService.initShopLogoUpload(
        readRouteParam(req, 'shopId'),
        user.id,
        req.body,
      );
      sendValidatedJson(res, 200, InitShopLogoUploadResponseSchema, grant);
    }),

    commitLogo: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const shop = await shopService.commitShopLogo(
        readRouteParam(req, 'shopId'),
        user.id,
        req.body,
      );
      sendValidatedJson(res, 200, ShopDetailDtoSchema, shop);
    }),

    removeLogo: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const shop = await shopService.removeShopLogo(readRouteParam(req, 'shopId'), user.id);
      sendValidatedJson(res, 200, ShopDetailDtoSchema, shop);
    }),

    getPublicLogo: asyncHandler(async (req: Request, res: Response) => {
      const requestedVersion = typeof req.query.v === 'string' ? req.query.v : undefined;
      const { stream, mimeType, versionMatched } = await shopService.openPublicShopLogoStream(
        readRouteParam(req, 'shopSlug'),
        requestedVersion,
      );
      sendPublicBrandingStream(res, stream, mimeType, versionMatched);
    }),
  };
}
