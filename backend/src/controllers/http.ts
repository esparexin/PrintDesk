import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import {
  createBadGatewayError,
  createForbiddenError,
  toPublicErrorResponse,
  type S3AssetStreamResult,
} from '@printdesk/server-core';

/**
 * Wraps an async Express handler so rejected promises consistently forward to error middleware.
 */
export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<void>,
): RequestHandler {
  return (req, res, next) => {
    void handler(req, res, next).catch(next);
  };
}

/**
 * Extracts a single route parameter string safely under strict TypeScript settings.
 */
export function readRouteParam(req: Request, key: string): string {
  const value = req.params[key];
  return typeof value === 'string' ? value : '';
}

export interface ResponseSchema<T> {
  parse(input: unknown): T;
}

/**
 * Sets strict no-store cache headers and content-sniffing protections on private endpoints.
 */
export function applyPrivateNoStoreHeaders(res: Response): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
}

/** Blocks direct top-level browser tab navigation to internal streaming endpoints. */
export function assertNotDirectDocumentNavigation(req: Request): void {
  const mode = req.header('sec-fetch-mode')?.toLowerCase();
  const dest = req.header('sec-fetch-dest')?.toLowerCase();
  if (mode === 'navigate' || dest === 'document') {
    throw createForbiddenError('Direct document URL access is disabled');
  }
}

/**
 * Validates an outgoing payload against its authoritative shared contract schema before sending JSON.
 */
export function sendValidatedJson<T>(
  res: Response,
  status: number,
  schema: ResponseSchema<T>,
  payload: unknown,
): void {
  res.status(status).json(schema.parse(payload));
}

/** Sends a sanitized 502 Bad Gateway ApiError JSON response when an upstream stream fails before headers flush. */
export function sendBadGatewayError(
  res: Response,
  message = 'Upstream asset transfer failed',
): void {
  if (res.headersSent) {
    if (!res.writableEnded) res.end();
    return;
  }
  const requestId =
    typeof res.locals['requestId'] === 'string' ? res.locals['requestId'] : undefined;
  const { statusCode, body } = toPublicErrorResponse(createBadGatewayError(message), requestId);
  res.status(statusCode).json(body);
}

/** Streams a validated branding asset with safe content-sniffing and cache headers. */
export function sendPublicBrandingStream(
  res: Response,
  stream: S3AssetStreamResult,
  mimeType: string,
  versionMatched = false,
): void {
  res.status(200);
  res.setHeader('Content-Type', mimeType || stream.contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Cache-Control',
    versionMatched
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=300, stale-while-revalidate=600',
  );
  if (stream.contentLength !== null) res.setHeader('Content-Length', String(stream.contentLength));
  const body = stream.body;
  const nodeStream =
    body instanceof Readable
      ? body
      : body && typeof (body as { getReader?: unknown }).getReader === 'function'
        ? Readable.fromWeb(body as NodeWebReadableStream<Uint8Array>)
        : Readable.from(body as AsyncIterable<Uint8Array>);
  nodeStream.once('error', () => {
    sendBadGatewayError(res);
  });
  nodeStream.pipe(res);
}
