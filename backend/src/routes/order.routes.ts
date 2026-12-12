import { Router } from 'express';
import { ORDER_ROUTES } from '@printdesk/contracts';
import { createOrderController } from '../controllers/order.controller.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import type { OrderService } from '../services/order.service.js';

export interface OrderRateLimitOptions {
  windowMs?: number;
  initMaxRequests?: number;
  createMaxRequests?: number;
  trackMaxRequests?: number;
}

const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_INIT_MAX = 60;
const DEFAULT_CREATE_MAX = 60;
const DEFAULT_TRACK_MAX = 120;

/**
 * Mounts public customer upload initialization, order creation, and private tracking routes.
 */
export function createOrderRouter(
  orderService: OrderService,
  rateLimits: OrderRateLimitOptions = {},
): Router {
  const router = Router();
  const controller = createOrderController(orderService);
  const windowMs = rateLimits.windowMs ?? DEFAULT_WINDOW_MS;

  const initLimiter = createRateLimiter({
    keyPrefix: 'customer-upload-init',
    windowMs,
    maxRequests: rateLimits.initMaxRequests ?? DEFAULT_INIT_MAX,
  });

  const createLimiter = createRateLimiter({
    keyPrefix: 'customer-order-create',
    windowMs,
    maxRequests: rateLimits.createMaxRequests ?? DEFAULT_CREATE_MAX,
  });

  const trackLimiter = createRateLimiter({
    keyPrefix: 'customer-order-track',
    windowMs,
    maxRequests: rateLimits.trackMaxRequests ?? DEFAULT_TRACK_MAX,
  });

  router.post(ORDER_ROUTES.initUpload, initLimiter, controller.initUpload);
  router.post(ORDER_ROUTES.createOrder, createLimiter, controller.createOrder);
  router.get(ORDER_ROUTES.trackOrder, trackLimiter, controller.trackOrder);

  return router;
}
