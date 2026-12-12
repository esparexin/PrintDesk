import { HealthResponseSchema, type HealthResponse } from '@printdesk/contracts';

/**
 * Builds the validated runtime status for the background worker service.
 */
export function getWorkerStatus(): HealthResponse {
  return HealthResponseSchema.parse({
    status: 'ok',
    service: 'worker',
    timestamp: new Date().toISOString(),
  });
}
