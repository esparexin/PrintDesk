import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { buildBackendHealth, buildBackendReadiness } from './routes/health.js';
import { startBackendServer } from './server.js';

export { buildBackendHealth, buildBackendReadiness, createApp, startBackendServer };

const isEntrypoint =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  startBackendServer().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : 'Backend startup failed';
    process.stderr.write(`${JSON.stringify({ level: 'error', service: 'backend', message })}\n`);
    process.exit(1);
  });
}
