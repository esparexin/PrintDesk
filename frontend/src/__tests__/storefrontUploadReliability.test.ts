import { afterEach, describe, expect, it, vi } from 'vitest';
import { uploadGrantBlob } from '../lib/api/presignedUpload';
import { AUTO_THUMBNAIL_MAX_BYTES } from '../lib/orderFormatting';
import { executeCustomerOrderSubmission } from '../lib/submitCustomerOrder';
import { createUploadQueueItems } from '../lib/uploadQueueState';

describe('Customer upload S3 reliability and thumbnail guard', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('skips thumbnail object URLs above AUTO_THUMBNAIL_MAX_BYTES and re-uploads stale files when session changes', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://api.printdesk.test');
    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    const pngHdr = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const small = new File([pngHdr], 'small.png', { type: 'image/png' });
    const large = new File([new Uint8Array(AUTO_THUMBNAIL_MAX_BYTES + 1)], 'huge.jpg', {
      type: 'image/jpeg',
    });
    const items = createUploadQueueItems([
      { file: small, mimeType: 'image/png' },
      { file: large, mimeType: 'image/jpeg' },
    ]);
    expect(items[0]?.previewUrl).toBe('blob:mock');
    expect(items[1]?.previewUrl).toBeNull();
    expect(createUrlSpy).toHaveBeenCalledTimes(1);

    let queue = createUploadQueueItems([
      { file: new File([pngHdr], 'a.png', { type: 'image/png' }), mimeType: 'image/png' },
      { file: new File([pngHdr], 'b.png', { type: 'image/png' }), mimeType: 'image/png' },
    ]);
    queue[0] = {
      ...queue[0]!,
      status: 'uploaded',
      uploadedBytes: queue[0]!.sizeBytes,
      progressPercent: 100,
    };
    const uploadedInNewSession: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (target: RequestInfo | URL) => {
        if (String(target).endsWith('/orders')) {
          const token = 'y'.repeat(40);
          return new Response(
            JSON.stringify({
              orderNumber: 'PD-4001',
              status: 'RECEIVED',
              trackingToken: token,
              trackingPath: `/track/${token}`,
              expiresAt: '2026-12-15T12:00:00.000Z',
              filesCount: 2,
            }),
            { status: 201 },
          );
        }
        return new Response(
          JSON.stringify({
            uploadSessionId: 'up_sess_fresh',
            expiresAt: new Date(Date.now() + 90_000).toISOString(),
            grants: queue.map((entry, idx) => ({
              clientFileId: entry.clientFileId,
              uploadId: `u_new_${idx}`,
              uploadUrl: `https://storage.invalid/put/${idx}`,
              expiresInSeconds: 180,
              requiredHeaders: { 'content-type': entry.mimeType },
            })),
          }),
          { status: 200 },
        );
      }),
    );

    const res = await executeCustomerOrderSubmission({
      shopSlug: 'demo-shop',
      customerName: 'Kalyan',
      printInstructions: '',
      expiryHours: 24,
      items: queue,
      activeSession: null,
      signal: new AbortController().signal,
      transport: async ({ grant }) => {
        uploadedInNewSession.push(grant.clientFileId);
      },
      onPhaseChange: () => undefined,
      onSessionReady: () => undefined,
      onFileUpdate: (id, patch) => {
        queue = queue.map((row) => (row.clientFileId === id ? { ...row, ...patch } : row));
      },
    });
    expect(res.outcome).toBe('success');
    expect(uploadedInNewSession).toHaveLength(2);
  });

  it('keeps active slow uploads alive via progress-aware stall watchdog and aborts stalled transfers', async () => {
    vi.useFakeTimers();
    try {
      class MockXhr {
        upload: { onprogress?: (e: ProgressEvent) => void } = {};
        onload?: () => void;
        onerror?: () => void;
        ontimeout?: () => void;
        status = 200;
        aborted = false;
        open() {}
        setRequestHeader() {}
        abort() {
          this.aborted = true;
        }
        send() {
          setTimeout(() => {
            if (!this.aborted) {
              this.upload.onprogress?.({
                loaded: 50,
                total: 100,
                lengthComputable: true,
              } as ProgressEvent);
            }
          }, 700);
          setTimeout(() => {
            if (!this.aborted) this.onload?.();
          }, 1400);
        }
      }
      vi.stubGlobal('XMLHttpRequest', MockXhr as unknown as typeof XMLHttpRequest);

      const okPromise = uploadGrantBlob({
        grant: { uploadUrl: 'https://s3.invalid/up', requiredHeaders: {} },
        file: new Blob(['x']),
        timeoutMs: 1000,
      });
      await vi.advanceTimersByTimeAsync(1500);
      await expect(okPromise).resolves.toBeUndefined();

      class StalledXhr extends MockXhr {
        override send() {}
      }
      vi.stubGlobal('XMLHttpRequest', StalledXhr as unknown as typeof XMLHttpRequest);
      const stalledPromise = uploadGrantBlob({
        grant: { uploadUrl: 'https://s3.invalid/stalled', requiredHeaders: {} },
        file: new Blob(['x']),
        timeoutMs: 1000,
      });
      const expectation = expect(stalledPromise).rejects.toMatchObject({ code: 'TIMEOUT' });
      await vi.advanceTimersByTimeAsync(1100);
      await expectation;
    } finally {
      vi.useRealTimers();
    }
  });
});
