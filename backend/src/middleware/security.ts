import crypto from 'node:crypto';
import express, {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import helmet from 'helmet';

const SAFE_REQUEST_ID = /^[a-zA-Z0-9._-]{1,64}$/;

function correlationMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('x-request-id');
  const requestId = incoming && SAFE_REQUEST_ID.test(incoming) ? incoming : crypto.randomUUID();
  res.locals['requestId'] = requestId;
  res.setHeader('x-request-id', requestId);
  next();
}

export function createSecurityMiddleware(): RequestHandler[] {
  return [
    helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }),
    correlationMiddleware,
    express.json({ limit: '64kb' }),
  ];
}
