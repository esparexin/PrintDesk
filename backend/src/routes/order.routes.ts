import { Router } from 'express';
import { LAYOUT_ROUTES, ORDER_ROUTES } from '@printdesk/contracts';
import { createOperatorOrderController } from '../controllers/operatorOrder.controller.js';
import { createOrderController } from '../controllers/order.controller.js';
import { createSavedLayoutController } from '../controllers/savedLayout.controller.js';
import {
  createRequireAuthMiddleware,
  createRequireCsrfMiddleware,
  createRequireShopCapabilityMiddleware,
} from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import type { AuthService } from '../services/auth.service.js';
import type { OperatorOrderService } from '../services/operatorOrder.service.js';
import type { OrderEventsBroker } from '../services/orderEventsBroker.js';
import type { OrderService } from '../services/order.service.js';
import type { SavedLayoutService } from '../services/savedLayout.service.js';

export interface OrderRateLimitOptions {
  windowMs?: number;
  initMaxRequests?: number;
  createMaxRequests?: number;
  trackMaxRequests?: number;
  authService?: AuthService | undefined;
  operatorOrderService?: OperatorOrderService | undefined;
  savedLayoutService?: SavedLayoutService | undefined;
  eventsBroker?: OrderEventsBroker | undefined;
}

const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_INIT_MAX = 60;
const DEFAULT_CREATE_MAX = 60;
const DEFAULT_TRACK_MAX = 120;

/**
 * Mounts public customer upload/tracking routes and authenticated operator order management routes.
 */
export function createOrderRouter(
  orderService: OrderService,
  options: OrderRateLimitOptions = {},
): Router {
  const router = Router();
  const controller = createOrderController(orderService);
  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;

  const initLimiter = createRateLimiter({
    keyPrefix: 'customer-upload-init',
    windowMs,
    maxRequests: options.initMaxRequests ?? DEFAULT_INIT_MAX,
  });
  const createLimiter = createRateLimiter({
    keyPrefix: 'customer-order-create',
    windowMs,
    maxRequests: options.createMaxRequests ?? DEFAULT_CREATE_MAX,
  });
  const trackLimiter = createRateLimiter({
    keyPrefix: 'customer-order-track',
    windowMs,
    maxRequests: options.trackMaxRequests ?? DEFAULT_TRACK_MAX,
  });

  router.post(ORDER_ROUTES.initUpload, initLimiter, controller.initUpload);
  router.post(ORDER_ROUTES.createOrder, createLimiter, controller.createOrder);
  router.get(ORDER_ROUTES.trackOrder, trackLimiter, controller.trackOrder);
  router.patch(
    ORDER_ROUTES.updateTrackingDownloadConsent,
    trackLimiter,
    controller.updateDownloadConsent,
  );

  if (options.authService && options.operatorOrderService) {
    const requireAuth = createRequireAuthMiddleware(options.authService);
    const requireCsrf = createRequireCsrfMiddleware(options.authService);
    const requireMember = createRequireShopCapabilityMiddleware('canOperateOrders');
    const opController = createOperatorOrderController(
      options.operatorOrderService,
      options.eventsBroker,
    );

    router.get(ORDER_ROUTES.orderEventsSse, requireAuth, requireMember, opController.streamEvents);
    router.get(ORDER_ROUTES.listOrders, requireAuth, requireMember, opController.listOrders);
    router.get(ORDER_ROUTES.orderDetail, requireAuth, requireMember, opController.getOrderDetail);
    router.get(
      ORDER_ROUTES.orderFileStream,
      requireAuth,
      requireMember,
      opController.streamOrderFile,
    );
    router.get(
      ORDER_ROUTES.orderFileDownload,
      requireAuth,
      requireMember,
      opController.downloadOrderFile,
    );
    router.patch(
      ORDER_ROUTES.updateOrderStatus,
      requireAuth,
      requireCsrf,
      requireMember,
      opController.updateOrderStatus,
    );

    if (options.savedLayoutService) {
      const layoutCtrl = createSavedLayoutController(options.savedLayoutService);
      router.get(LAYOUT_ROUTES.listLayouts, requireAuth, requireMember, layoutCtrl.listLayouts);
      router.post(
        LAYOUT_ROUTES.createLayout,
        requireAuth,
        requireCsrf,
        requireMember,
        layoutCtrl.createLayout,
      );
      router.get(LAYOUT_ROUTES.getLayout, requireAuth, requireMember, layoutCtrl.getLayout);
      router.patch(
        LAYOUT_ROUTES.updateLayout,
        requireAuth,
        requireCsrf,
        requireMember,
        layoutCtrl.updateLayout,
      );
      router.patch(
        LAYOUT_ROUTES.updateLayoutStatus,
        requireAuth,
        requireCsrf,
        requireMember,
        layoutCtrl.updateLayoutStatus,
      );
      router.delete(
        LAYOUT_ROUTES.deleteLayout,
        requireAuth,
        requireCsrf,
        requireMember,
        layoutCtrl.deleteLayout,
      );
    }
  }

  return router;
}
