import { Router, type Request, type Response } from 'express';
import {
  HEALTH_ROUTE_PATH,
  HealthResponseSchema,
  READINESS_ROUTE_PATH,
  ReadinessResponseSchema,
  type HealthResponse,
  type ReadinessResponse,
} from '@printdesk/contracts';
import { isMongoReady } from '@printdesk/server-core';

export function buildBackendHealth(): HealthResponse {
  return HealthResponseSchema.parse({
    status: 'ok',
    service: 'backend',
    timestamp: new Date().toISOString(),
  });
}

export function buildBackendReadiness(dbReady = isMongoReady()): ReadinessResponse {
  return ReadinessResponseSchema.parse({
    status: dbReady ? 'ready' : 'not_ready',
    service: 'backend',
    timestamp: new Date().toISOString(),
    checks: {
      database: dbReady ? 'up' : 'down',
    },
  });
}

export function createHealthRouter(): Router {
  const router = Router();

  router.get(HEALTH_ROUTE_PATH, (_req: Request, res: Response) => {
    res.status(200).json(buildBackendHealth());
  });

  router.get(READINESS_ROUTE_PATH, (_req: Request, res: Response) => {
    const payload = buildBackendReadiness();
    res.status(payload.status === 'ready' ? 200 : 503).json(payload);
  });

  return router;
}
