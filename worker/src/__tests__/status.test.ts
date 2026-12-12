import { afterEach, describe, expect, it, vi } from 'vitest';
import { getWorkerStatus, startWorker } from '../index.js';

describe('worker infrastructure', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('builds a valid worker runtime status payload', () => {
    const status = getWorkerStatus();
    expect(status.status).toBe('ok');
    expect(status.service).toBe('worker');
    expect(Number.isNaN(Date.parse(status.timestamp))).toBe(false);
  });

  it('initializes worker lifecycle with shared infrastructure and idempotent shutdown', async () => {
    const connect = vi.fn().mockResolvedValue(undefined);
    const disconnect = vi.fn().mockResolvedValue(undefined);

    const worker = await startWorker(
      {
        NODE_ENV: 'test',
        LOG_LEVEL: 'error',
        MONGODB_URI: 'mongodb://127.0.0.1:27017',
        MONGODB_DB_NAME: 'printdesk_worker_test',
        WORKER_CONCURRENCY: '4',
        WORKER_POLL_INTERVAL_MS: '2000',
      },
      false,
      { connect, disconnect },
    );

    expect(connect).toHaveBeenCalledWith(
      expect.objectContaining({ dbName: 'printdesk_worker_test' }),
    );
    await worker.shutdown('SIGINT');
    await worker.shutdown('SIGTERM');
    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});
