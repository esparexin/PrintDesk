import { afterEach, describe, expect, it, vi } from 'vitest';
import nextConfig from '../../next.config';
import { revalidate as storefrontRevalidate } from '../app/s/[shopSlug]/page';
import { ApiClientError } from '../lib/apiClient';
import {
  STOREFRONT_UPLOAD_CONCURRENCY,
  executeCustomerOrderSubmission,
} from '../lib/submitCustomerOrder';
import {
  createUploadQueueItems,
  type ActiveUploadSession,
  type UploadQueueItem,
} from '../lib/uploadQueueState';

function makePngBatch(total: number): UploadQueueItem[] {
  const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const list = Array.from({ length: total }, (_, index) => ({
    file: new File([bytes], `batch-${index}.png`, { type: 'image/png' }),
    mimeType: 'image/png' as const,
  }));
  return createUploadQueueItems(list);
}

describe('Phase 03 storefront concurrency and asset caching optimizations', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('bounds concurrent presigned uploads and retries only failed files cleanly', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://api.printdesk.test');
    let queue = makePngBatch(4);
    let inFlight = 0;
    let peakInFlight = 0;
    let shouldFailIndexOne = true;
    const uploadOrder: string[] = [];

    const stubFetch = vi.fn(async (target: RequestInfo | URL) => {
      const href = String(target);
      if (href.endsWith('/orders')) {
        const token = 'z'.repeat(40);
        return new Response(
          JSON.stringify({
            orderNumber: 'PD-3099',
            status: 'RECEIVED',
            trackingToken: token,
            trackingPath: `/track/${token}`,
            expiresAt: '2026-12-15T12:00:00.000Z',
            filesCount: queue.length,
          }),
          { status: 201 },
        );
      }
      const grants = queue.map((entry, idx) => ({
        clientFileId: entry.clientFileId,
        uploadId: `u_${idx}`,
        uploadUrl: `https://storage.invalid/put/${idx}`,
        expiresInSeconds: 180,
        requiredHeaders: { 'content-type': entry.mimeType },
      }));
      return new Response(
        JSON.stringify({
          uploadSessionId: 'up_sess_batch',
          expiresAt: new Date(Date.now() + 90_000).toISOString(),
          grants,
        }),
        { status: 200 },
      );
    });
    vi.stubGlobal('fetch', stubFetch);

    const runUpload: NonNullable<
      Parameters<typeof executeCustomerOrderSubmission>[0]['transport']
    > = async ({ grant }) => {
      uploadOrder.push(grant.clientFileId);
      inFlight += 1;
      peakInFlight = Math.max(peakInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 12));
      inFlight -= 1;
      if (shouldFailIndexOne && grant.clientFileId === queue[1]?.clientFileId) {
        shouldFailIndexOne = false;
        throw new ApiClientError(0, 'TIMEOUT', 'Timed out');
      }
    };

    let savedSession: ActiveUploadSession | null = null;
    const submitAttempt = () =>
      executeCustomerOrderSubmission({
        shopSlug: 'demo-shop',
        customerName: 'Meera',
        printInstructions: 'Double-sided A4',
        expiryHours: 24,
        items: queue,
        activeSession: savedSession,
        signal: new AbortController().signal,
        transport: runUpload,
        onPhaseChange: () => undefined,
        onSessionReady(nextSession) {
          savedSession = nextSession;
        },
        onFileUpdate(targetId, changes) {
          queue = queue.map((row) =>
            row.clientFileId === targetId ? { ...row, ...changes } : row,
          );
        },
      });

    const partialResult = await submitAttempt();
    expect(STOREFRONT_UPLOAD_CONCURRENCY).toBe(2);
    expect(peakInFlight).toBe(2);
    expect(uploadOrder).toEqual(queue.map((row) => row.clientFileId));
    expect(partialResult.outcome).toBe('partial_failure');
    expect(queue.filter((row) => row.status === 'uploaded')).toHaveLength(3);
    expect(queue[1]?.status).toBe('failed');

    const finalResult = await submitAttempt();
    expect(finalResult).toMatchObject({ outcome: 'success', order: { orderNumber: 'PD-3099' } });
    expect(uploadOrder).toHaveLength(5);
  });

  it('configures safe non-immutable public asset headers and storefront ISR window', async () => {
    expect(storefrontRevalidate).toBe(3600);
    const rules = (await nextConfig.headers?.()) ?? [];
    const map = Object.fromEntries(rules.map((r) => [r.source, r.headers]));

    const brandHeader = map['/branding/:path*']?.find((h) => h.key === 'Cache-Control')?.value;
    const wasmHeader = map['/vendor/mediapipe/:path*']?.find(
      (h) => h.key === 'Cache-Control',
    )?.value;

    expect(brandHeader).toContain('public');
    expect(brandHeader).toContain('max-age=3600');
    expect(brandHeader).not.toContain('immutable');
    expect(wasmHeader).toContain('public');
    expect(wasmHeader).toContain('max-age=86400');
    expect(wasmHeader).not.toContain('immutable');
  });
});
