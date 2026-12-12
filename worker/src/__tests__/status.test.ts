import { describe, expect, it } from 'vitest';
import { getWorkerStatus } from '../index.js';

describe('worker foundation', () => {
  it('builds a valid worker runtime status payload', () => {
    const status = getWorkerStatus();
    expect(status.status).toBe('ok');
    expect(status.service).toBe('worker');
    expect(Number.isNaN(Date.parse(status.timestamp))).toBe(false);
  });
});
