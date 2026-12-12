import type { NextFunction, Request, RequestHandler, Response } from 'express';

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
