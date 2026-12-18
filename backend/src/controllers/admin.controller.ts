import type { Request, Response } from 'express';
import {
  AdminActivityResponseSchema,
  AdminBillingConfigDtoSchema,
  AdminDashboardSummaryDtoSchema,
  AdminShopListResponseSchema,
  AdminShopRowDtoSchema,
  BillingInvoiceListResponseSchema,
  BillingPaymentDtoSchema,
  BillingPaymentListResponseSchema,
  createPaginatedResponseSchema,
  OwnerSubscriptionDtoSchema,
  SubscriptionPlanDtoSchema,
  SubscriptionPlanListResponseSchema,
} from '@printdesk/contracts';
import { createServiceUnavailableError } from '@printdesk/server-core';
import { getAuthenticatedState } from '../middleware/auth.js';
import type { AdminService } from '../services/admin.service.js';
import type { BillingService } from '../services/billing.service.js';
import {
  applyPrivateNoStoreHeaders,
  asyncHandler,
  readRouteParam,
  sendValidatedJson,
} from './http.js';

const OwnerSubscriptionListSchema = createPaginatedResponseSchema(OwnerSubscriptionDtoSchema);

/**
 * Express request handlers for Super Admin dashboard, shops, plans, subscriptions, and activity.
 */
export function createAdminController(adminService: AdminService, billingService?: BillingService) {
  function requireBilling(): BillingService {
    if (!billingService) {
      throw createServiceUnavailableError('Billing service unavailable');
    }
    return billingService;
  }

  return {
    getDashboard: asyncHandler(async (_req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const summary = await adminService.getDashboard();
      sendValidatedJson(res, 200, AdminDashboardSummaryDtoSchema, summary);
    }),

    listShops: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const payload = await adminService.listShops(req.query);
      sendValidatedJson(res, 200, AdminShopListResponseSchema, payload);
    }),

    updateShopStatus: asyncHandler(async (req: Request, res: Response) => {
      const { user, context } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const updated = await adminService.updateShopStatus(
        readRouteParam(req, 'shopId'),
        user.id,
        req.body,
        context.platformAccess,
      );
      sendValidatedJson(res, 200, AdminShopRowDtoSchema, updated);
    }),

    listPlans: asyncHandler(async (_req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const payload = await adminService.listPlans();
      sendValidatedJson(res, 200, SubscriptionPlanListResponseSchema, payload);
    }),

    createPlan: asyncHandler(async (req: Request, res: Response) => {
      const { user, context } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const created = await adminService.createPlan(
        user.id,
        req.body,
        context.platformAccess?.roleKey,
      );
      sendValidatedJson(res, 201, SubscriptionPlanDtoSchema, created);
    }),

    updatePlan: asyncHandler(async (req: Request, res: Response) => {
      const { user, context } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const updated = await adminService.updatePlan(
        readRouteParam(req, 'planId'),
        user.id,
        req.body,
        context.platformAccess?.roleKey,
      );
      sendValidatedJson(res, 200, SubscriptionPlanDtoSchema, updated);
    }),

    publishPlan: asyncHandler(async (req: Request, res: Response) => {
      const { user, context } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const updated = await adminService.publishPlan(
        readRouteParam(req, 'planId'),
        user.id,
        context.platformAccess?.roleKey,
      );
      sendValidatedJson(res, 200, SubscriptionPlanDtoSchema, updated);
    }),

    archivePlan: asyncHandler(async (req: Request, res: Response) => {
      const { user, context } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const updated = await adminService.archivePlan(
        readRouteParam(req, 'planId'),
        user.id,
        context.platformAccess?.roleKey,
      );
      sendValidatedJson(res, 200, SubscriptionPlanDtoSchema, updated);
    }),

    listSubscriptions: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const payload = await adminService.listSubscriptions(req.query);
      sendValidatedJson(res, 200, OwnerSubscriptionListSchema, payload);
    }),

    updateOwnerSubscription: asyncHandler(async (req: Request, res: Response) => {
      const { user, context } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const updated = await adminService.updateOwnerSubscription(
        readRouteParam(req, 'ownerUserId'),
        user.id,
        req.body,
        context.platformAccess?.roleKey,
      );
      sendValidatedJson(res, 200, OwnerSubscriptionDtoSchema, updated);
    }),

    listActivity: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const payload = await adminService.listActivity(req.query);
      sendValidatedJson(res, 200, AdminActivityResponseSchema, payload);
    }),

    listPayments: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const payload = await requireBilling().listAdminPayments(req.query);
      sendValidatedJson(res, 200, BillingPaymentListResponseSchema, payload);
    }),

    decideOfflinePayment: asyncHandler(async (req: Request, res: Response) => {
      const { user, context } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const updated = await requireBilling().decideOfflinePayment(
        readRouteParam(req, 'paymentId'),
        user.id,
        req.body,
        context.platformAccess?.roleKey,
      );
      sendValidatedJson(res, 200, BillingPaymentDtoSchema, updated);
    }),

    listInvoices: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const payload = await requireBilling().listAdminInvoices(req.query);
      sendValidatedJson(res, 200, BillingInvoiceListResponseSchema, payload);
    }),

    getPaymentConfig: asyncHandler(async (_req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      sendValidatedJson(res, 200, AdminBillingConfigDtoSchema, requireBilling().getAdminConfig());
    }),
  };
}
