import { verifyHmacHash } from './crypto.js';
import type { RazorpayEnv } from './env.js';
import {
  createServiceUnavailableError,
  createUnauthorizedError,
  createValidationError,
} from './errors.js';

const RAZORPAY_ORDERS_URL = 'https://api.razorpay.com/v1/orders' as const;

export interface CreateRazorpayOrderParams {
  amountMinor: number;
  currency: string;
  receipt: string;
  notes?: Record<string, string>;
}

export interface RazorpayRemoteOrder {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
}

export interface RazorpayGateway {
  isConfigured(): boolean;
  isWebhookConfigured(): boolean;
  getKeyId(): string | null;
  createOrder(input: CreateRazorpayOrderParams): Promise<RazorpayRemoteOrder>;
  verifyCheckoutSignature(input: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }): boolean;
  verifyWebhookSignature(rawBody: string, signature: string): boolean;
}

/**
 * Server-authoritative Razorpay Orders REST client and constant-time HMAC signature verifier.
 */
export function createRazorpayClient(
  env: RazorpayEnv,
  fetchImpl: typeof fetch = fetch,
): RazorpayGateway {
  return {
    isConfigured: () => env.configured,
    isWebhookConfigured: () => env.webhookConfigured,
    getKeyId: () => env.keyId,

    async createOrder(input) {
      if (!env.configured || !env.keyId || !env.keySecret) {
        throw createServiceUnavailableError(
          'Razorpay credentials are not configured',
          'Online payment checkout is currently unavailable. Please use manual payment or try again later.',
        );
      }
      if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) {
        throw createValidationError('Order amount must be a positive minor-unit integer');
      }

      const authHeader = `Basic ${Buffer.from(`${env.keyId}:${env.keySecret}`).toString('base64')}`;
      let response: Response;
      try {
        response = await fetchImpl(RAZORPAY_ORDERS_URL, {
          method: 'POST',
          headers: {
            authorization: authHeader,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            amount: input.amountMinor,
            currency: input.currency,
            receipt: input.receipt,
            ...(input.notes ? { notes: input.notes } : {}),
          }),
          signal: AbortSignal.timeout(10_000),
        });
      } catch (err) {
        throw createServiceUnavailableError(
          'Razorpay order creation request failed or timed out',
          'Payment gateway temporarily unavailable. Please try again.',
          err,
        );
      }

      if (!response.ok) {
        throw createServiceUnavailableError(
          `Razorpay order API returned status ${response.status}`,
          'Unable to initialize payment gateway checkout. Please try again.',
        );
      }

      const data = (await response.json()) as Partial<RazorpayRemoteOrder>;
      if (!data.id || typeof data.amount !== 'number' || !data.currency) {
        throw createServiceUnavailableError(
          'Razorpay order API returned an unexpected payload',
          'Payment gateway response was invalid.',
        );
      }
      return {
        id: data.id,
        amount: data.amount,
        currency: data.currency,
        receipt: data.receipt ?? input.receipt,
        status: data.status ?? 'created',
      };
    },

    verifyCheckoutSignature({ razorpayOrderId, razorpayPaymentId, razorpaySignature }) {
      if (!env.configured || !env.keySecret) {
        throw createUnauthorizedError('Razorpay checkout secret is not configured');
      }
      return verifyHmacHash(
        `${razorpayOrderId}|${razorpayPaymentId}`,
        razorpaySignature,
        env.keySecret,
      );
    },

    verifyWebhookSignature(rawBody, signature) {
      if (!env.webhookConfigured || !env.webhookSecret || !signature) {
        return false;
      }
      return verifyHmacHash(rawBody, signature, env.webhookSecret);
    },
  };
}
