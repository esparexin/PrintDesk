import type { ErrorRequestHandler, NextFunction, Request, Response } from 'express';
import { AppError, toPublicErrorResponse, type Logger } from '@printdesk/server-core';

export function notFoundHandler(_req: Request, _res: Response, next: NextFunction): void {
  next(new AppError({ code: 'NOT_FOUND', statusCode: 404, message: 'Route not found' }));
}

export function createErrorHandler(logger?: Logger): ErrorRequestHandler {
  return (err: unknown, _req: Request, res: Response, _next: NextFunction): void => {
    const requestId =
      typeof res.locals['requestId'] === 'string' ? res.locals['requestId'] : undefined;
    const { statusCode, body } = toPublicErrorResponse(err, requestId);

    if (statusCode >= 500) {
      logger?.error('Unhandled backend request error', {
        requestId,
        code: body.code,
        statusCode,
        error: err,
      });
    } else if (statusCode >= 400 && statusCode !== 404) {
      logger?.warn('Rejected backend request', {
        requestId,
        code: body.code,
        statusCode,
      });
    }

    res.status(statusCode).json(body);
  };
}
