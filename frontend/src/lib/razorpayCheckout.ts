import type { CreateRazorpayOrderResponse } from '@printdesk/contracts';

const RAZORPAY_CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

interface RazorpayHandlerSuccess {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayCheckoutInstance {
  open(): void;
  on(event: 'payment.failed', handler: (err: { error?: { description?: string } }) => void): void;
}

interface RazorpayConstructor {
  new (options: Record<string, unknown>): RazorpayCheckoutInstance;
}

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

export type RazorpayCheckoutOutcome =
  | {
      status: 'AUTHORIZED';
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    }
  | { status: 'DISMISSED' };

let scriptPromise: Promise<RazorpayConstructor> | null = null;

/** Loads Razorpay Checkout strictly on demand when an owner initiates online payment. */
function loadRazorpayScript(): Promise<RazorpayConstructor> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout requires a browser environment.'));
  }
  if (window.Razorpay) {
    return Promise.resolve(window.Razorpay);
  }
  if (scriptPromise) {
    return scriptPromise;
  }
  scriptPromise = new Promise<RazorpayConstructor>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = RAZORPAY_CHECKOUT_SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      if (window.Razorpay) {
        resolve(window.Razorpay);
      } else {
        scriptPromise = null;
        reject(new Error('Razorpay Checkout did not initialize properly.'));
      }
    };
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('Unable to load Razorpay Checkout. Check your network and try again.'));
    };
    document.body.appendChild(script);
  });
  return scriptPromise;
}

/** Opens the official Razorpay Checkout modal for a server-issued order. */
export async function openRazorpayCheckout(
  order: CreateRazorpayOrderResponse,
): Promise<RazorpayCheckoutOutcome> {
  const Razorpay = await loadRazorpayScript();
  return new Promise<RazorpayCheckoutOutcome>((resolve, reject) => {
    let settled = false;
    const instance = new Razorpay({
      key: order.razorpayKeyId,
      amount: order.amountMinor,
      currency: order.currency,
      name: 'PrintDesk',
      description: `${order.planName} (${order.billingCycle === 'YEARLY' ? 'Yearly' : 'Monthly'})`,
      order_id: order.razorpayOrderId,
      prefill: {
        email: order.prefillEmail,
        ...(order.prefillName ? { name: order.prefillName } : {}),
      },
      theme: { color: '#111827' },
      handler: (response: RazorpayHandlerSuccess) => {
        if (settled) return;
        settled = true;
        resolve({
          status: 'AUTHORIZED',
          razorpayOrderId: response.razorpay_order_id,
          razorpayPaymentId: response.razorpay_payment_id,
          razorpaySignature: response.razorpay_signature,
        });
      },
      modal: {
        ondismiss: () => {
          if (settled) return;
          settled = true;
          resolve({ status: 'DISMISSED' });
        },
      },
    });
    instance.on('payment.failed', (event) => {
      if (settled) return;
      settled = true;
      reject(new Error(event.error?.description || 'Payment failed at gateway.'));
    });
    instance.open();
  });
}
