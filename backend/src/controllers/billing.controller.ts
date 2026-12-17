import type { Request, Response } from 'express';
import {
  BillingInvoiceDtoSchema,
  BillingPaymentDtoSchema,
  canAdminPerform,
  CreateRazorpayOrderResponseSchema,
  OwnerBillingOverviewResponseSchema,
  RazorpayWebhookResponseSchema,
} from '@printdesk/contracts';
import { createValidationError } from '@printdesk/server-core';
import { getAuthenticatedState, resolveContextAdminRole } from '../middleware/auth.js';
import type { BillingService } from '../services/billing.service.js';
import {
  applyPrivateNoStoreHeaders,
  asyncHandler,
  readRouteParam,
  sendValidatedJson,
} from './http.js';

/** Express handlers for owner subscription billing, Razorpay checkout, invoices, and webhooks. */
export function createBillingController(billingService: BillingService) {
  return {
    getOverview: asyncHandler(async (_req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const payload = await billingService.getOwnerOverview(user.id);
      sendValidatedJson(res, 200, OwnerBillingOverviewResponseSchema, payload);
    }),

    createRazorpayOrder: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const payload = await billingService.createRazorpayOrder(user.id, req.body);
      sendValidatedJson(res, 201, CreateRazorpayOrderResponseSchema, payload);
    }),

    verifyRazorpayPayment: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const payload = await billingService.verifyRazorpayPayment(user.id, req.body);
      sendValidatedJson(res, 200, BillingPaymentDtoSchema, payload);
    }),

    submitOfflinePayment: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const payload = await billingService.submitOfflinePayment(user.id, req.body);
      sendValidatedJson(res, 201, BillingPaymentDtoSchema, payload);
    }),

    getInvoiceDetail: asyncHandler(async (req: Request, res: Response) => {
      const { user, context } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const payload = await billingService.getOwnerInvoice(
        readRouteParam(req, 'invoiceId'),
        user.id,
        canAdminPerform(resolveContextAdminRole(context), 'canManageBilling'),
      );
      sendValidatedJson(res, 200, BillingInvoiceDtoSchema, payload);
    }),

    handleRazorpayWebhook: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const rawBody = Buffer.isBuffer(req.body)
        ? req.body
        : typeof req.body === 'string'
          ? Buffer.from(req.body, 'utf8')
          : null;
      if (!rawBody) {
        throw createValidationError('Expected raw Razorpay webhook body');
      }
      const signature = req.header('x-razorpay-signature');
      const result = await billingService.handleRazorpayWebhook(rawBody, signature);
      sendValidatedJson(res, 200, RazorpayWebhookResponseSchema, result);
    }),
  };
}
