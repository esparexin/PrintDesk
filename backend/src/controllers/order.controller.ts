import type { Request, Response } from 'express';
import {
  CreateOrderResponseSchema,
  InitUploadSessionResponseSchema,
  PublicOrderTrackingDtoSchema,
} from '@printdesk/contracts';
import type { OrderService } from '../services/order.service.js';
import { asyncHandler, readRouteParam, sendValidatedJson } from './http.js';

function applyPrivateOrderHeaders(res: Response): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
}

/**
 * Creates Express controllers for public customer upload initiation, order creation, and tracking.
 */
export function createOrderController(orderService: OrderService) {
  return {
    initUpload: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateOrderHeaders(res);
      const session = await orderService.initCustomerUpload(
        readRouteParam(req, 'shopSlug'),
        req.body,
      );
      sendValidatedJson(res, 200, InitUploadSessionResponseSchema, session);
    }),

    createOrder: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateOrderHeaders(res);
      const order = await orderService.createCustomerOrder(
        readRouteParam(req, 'shopSlug'),
        req.body,
      );
      sendValidatedJson(res, 201, CreateOrderResponseSchema, order);
    }),

    trackOrder: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateOrderHeaders(res);
      const tracked = await orderService.trackCustomerOrder(readRouteParam(req, 'trackingToken'));
      sendValidatedJson(res, 200, PublicOrderTrackingDtoSchema, tracked);
    }),

    updateDownloadConsent: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateOrderHeaders(res);
      const tracked = await orderService.updateCustomerDownloadConsent(
        readRouteParam(req, 'trackingToken'),
        req.body,
      );
      sendValidatedJson(res, 200, PublicOrderTrackingDtoSchema, tracked);
    }),

    deleteOrderFiles: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateOrderHeaders(res);
      const tracked = await orderService.deleteCustomerOrderFiles(
        readRouteParam(req, 'trackingToken'),
      );
      sendValidatedJson(res, 200, PublicOrderTrackingDtoSchema, tracked);
    }),
  };
}
