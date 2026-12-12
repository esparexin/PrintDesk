import { describe, expect, it } from 'vitest';
import { buildBackendHealth, createApp } from '../index.js';

describe('backend foundation', () => {
  it('builds a valid backend health payload', () => {
    const payload = buildBackendHealth();
    expect(payload.status).toBe('ok');
    expect(payload.service).toBe('backend');
    expect(Number.isNaN(Date.parse(payload.timestamp))).toBe(false);
  });

  it('creates an Express application with x-powered-by disabled', () => {
    const app = createApp();
    expect(app.get('x-powered-by')).toBe(false);
  });
});
