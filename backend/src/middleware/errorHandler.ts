import type {
  ErrorRequestHandler,
  Express,
  NextFunction,
  Request,
  RequestHandler,
  Response,
} from 'express';
import {
  createMethodNotAllowedError,
  createNotFoundError,
  toPublicErrorResponse,
  type Logger,
} from '@printdesk/server-core';

interface RouterLayerLike {
  route?: {
    methods?: Record<string, boolean>;
  };
  handle?: {
    stack?: RouterLayerLike[];
  };
  match?: (path: string) => { path?: string } | false;
}

function collectAllowedMethods(
  layers: readonly RouterLayerLike[],
  requestPath: string,
  methods: Set<string>,
): void {
  for (const layer of layers) {
    if (layer.route) {
      if (layer.match?.(requestPath)) {
        for (const [method, enabled] of Object.entries(layer.route.methods ?? {})) {
          if (!enabled || method === '_all') continue;
          const upper = method.toUpperCase();
          methods.add(upper);
          if (upper === 'GET') methods.add('HEAD');
        }
      }
      continue;
    }
    const nestedStack = layer.handle?.stack;
    if (!Array.isArray(nestedStack)) continue;
    const matched = layer.match ? layer.match(requestPath) : { path: '' };
    if (!matched) continue;
    const prefix = typeof matched.path === 'string' && matched.path !== '/' ? matched.path : '';
    const subPath =
      prefix && requestPath.startsWith(prefix)
        ? requestPath.slice(prefix.length) || '/'
        : requestPath;
    collectAllowedMethods(nestedStack, subPath, methods);
  }
}

/**
 * Returns 405 Method Not Allowed (with Allow header) when a path exists for another method, else 404.
 */
export function createRouteFallbackHandler(app: Express): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const stack = (app as unknown as { router?: { stack?: RouterLayerLike[] } }).router?.stack;
    if (Array.isArray(stack)) {
      const allowed = new Set<string>();
      collectAllowedMethods(stack, req.path, allowed);
      if (allowed.size > 0) {
        res.setHeader('Allow', [...allowed].sort().join(', '));
        next(createMethodNotAllowedError('HTTP method is not allowed for this endpoint.'));
        return;
      }
    }
    next(createNotFoundError('Route not found'));
  };
}

export function createErrorHandler(logger?: Logger): ErrorRequestHandler {
  return (err: unknown, _req: Request, res: Response, _next: NextFunction): void => {
    const requestId =
      typeof res.locals['requestId'] === 'string' ? res.locals['requestId'] : undefined;
    const { statusCode, body } = toPublicErrorResponse(err, requestId);

    if (statusCode === 429 && body.retryAfterSeconds && !res.getHeader('Retry-After')) {
      res.setHeader('Retry-After', String(body.retryAfterSeconds));
    }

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
