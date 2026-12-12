import express, { type Express, type Request, type Response } from 'express';
import { HEALTH_ROUTE_PATH, HealthResponseSchema, type HealthResponse } from '@printdesk/contracts';

/**
 * Builds the validated health payload for the backend service.
 */
export function buildBackendHealth(): HealthResponse {
  return HealthResponseSchema.parse({
    status: 'ok',
    service: 'backend',
    timestamp: new Date().toISOString(),
  });
}

/**
 * Creates the Express application instance without binding a port.
 */
export function createApp(): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.get(HEALTH_ROUTE_PATH, (_req: Request, res: Response) => {
    res.status(200).json(buildBackendHealth());
  });

  return app;
}
