import crypto from 'node:crypto';
import { BILLING_ROUTES } from '@printdesk/contracts';
import express, {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import helmet from 'helmet';

const SAFE_REQUEST_ID = /^[a-zA-Z0-9._-]{1,64}$/;
const jsonBodyParser = express.json({ limit: '64kb' });

function correlationMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('x-request-id');
  const requestId = incoming && SAFE_REQUEST_ID.test(incoming) ? incoming : crypto.randomUUID();
  res.locals['requestId'] = requestId;
  res.setHeader('x-request-id', requestId);
  next();
}

function conditionalJsonMiddleware(req: Request, res: Response, next: NextFunction): void {
  // Razorpay webhooks require exact raw bytes for HMAC signature verification.
  if (req.path === BILLING_ROUTES.razorpayWebhook && req.method === 'POST') {
    next();
    return;
  }
  jsonBodyParser(req, res, next);
}

export function createSecurityMiddleware(): RequestHandler[] {
  return [
    helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }),
    correlationMiddleware,
    conditionalJsonMiddleware,
  ];
}
