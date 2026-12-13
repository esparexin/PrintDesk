import { describe, expect, it, vi } from 'vitest';
import { executeCustomerOrderSubmission } from '../lib/submitCustomerOrder';
import {
  createUploadQueueItems,
  type ActiveUploadSession,
  type UploadQueueItem,
} from '../lib/uploadQueueState';

describe('Customer upload magic-header pre-check and commit 400 retry recovery', () => {
  it('allows JPEG-in-.png screenshots, rejects scripts before init, and resets session after commit 400', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://api.printdesk.test');
    try {
      const svgAsPng = new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'], 'bad.png', {
        type: 'image/png',
      });
      let initCalls = 0;
      let createCalls = 0;
      let jpegItems: UploadQueueItem[] = [];

      vi.stubGlobal(
        'fetch',
        vi.fn(async (input: RequestInfo | URL) => {
          const url = String(input);
          if (url.includes('/uploads/init')) {
            initCalls += 1;
            const item = jpegItems[0]!;
            return new Response(
              JSON.stringify({
                uploadSessionId: `sess_${initCalls}`,
                expiresAt: new Date(Date.now() + 600_000).toISOString(),
                grants: [
                  {
                    clientFileId: item.clientFileId,
                    uploadId: `up_${initCalls}`,
                    uploadUrl: `https://s3.invalid/upload/${item.clientFileId}`,
                    expiresInSeconds: 120,
                    requiredHeaders: { 'content-type': item.mimeType },
                  },
                ],
              }),
              { status: 200 },
            );
          }
          if (url.includes('/orders')) {
            createCalls += 1;
            if (createCalls === 1) {
              return new Response(
                JSON.stringify({
                  code: 'VALIDATION_ERROR',
                  message: 'Malformed JPEG: missing EOI end marker',
                }),
                { status: 400 },
              );
            }
            return new Response(
              JSON.stringify({
                orderNumber: 'PD-1002',
                status: 'RECEIVED',
                trackingToken: 't'.repeat(40),
                trackingPath: `/track/${'t'.repeat(40)}`,
                expiresAt: '2026-12-13T10:00:00.000Z',
                filesCount: 1,
              }),
              { status: 201 },
            );
          }
          return new Response(null, { status: 404 });
        }),
      );

      const badRes = await executeCustomerOrderSubmission({
        shopSlug: 'naimisha-xerox',
        customerName: 'Kalyan',
        printInstructions: '',
        expiryHours: 24,
        items: createUploadQueueItems([{ file: svgAsPng, mimeType: 'image/png' }]),
        activeSession: null,
        signal: new AbortController().signal,
        transport: async () => undefined,
        onPhaseChange: () => undefined,
        onSessionReady: () => undefined,
        onFileUpdate: () => undefined,
      });
      expect(badRes.outcome).toBe('validation_error');
      if (badRes.outcome === 'validation_error') {
        expect(badRes.fieldErrors['files']).toContain('bad.png');
      }
      expect(initCalls).toBe(0);

      const jpegAsPng = new File(
        [Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46])],
        'Screenshot.png',
        { type: 'image/png' },
      );
      jpegItems = createUploadQueueItems([{ file: jpegAsPng, mimeType: 'image/png' }]);
      let activeSession: ActiveUploadSession | null = null;
      let expiredResetCount = 0;

      const run = () =>
        executeCustomerOrderSubmission({
          shopSlug: 'naimisha-xerox',
          customerName: 'Kalyan',
          printInstructions: '',
          expiryHours: 24,
          items: jpegItems,
          activeSession,
          signal: new AbortController().signal,
          transport: async () => undefined,
          onPhaseChange: () => undefined,
          onSessionReady: (session) => {
            activeSession = session;
          },
          onSessionExpired: () => {
            expiredResetCount += 1;
            activeSession = null;
            jpegItems = jpegItems.map((it) => ({
              ...it,
              status: 'ready',
              uploadedBytes: 0,
              progressPercent: 0,
            }));
          },
          onFileUpdate: (id, patch) => {
            jpegItems = jpegItems.map((it) => (it.clientFileId === id ? { ...it, ...patch } : it));
          },
        });

      const firstCommitFail = await run();
      expect(firstCommitFail).toMatchObject({
        outcome: 'error',
        failureKind: 'validation',
        message: 'Malformed JPEG: missing EOI end marker',
      });
      expect(expiredResetCount).toBe(1);
      expect(activeSession).toBeNull();
      expect(jpegItems[0]?.status).toBe('ready');

      const retryOk = await run();
      expect(retryOk).toMatchObject({ outcome: 'success', order: { orderNumber: 'PD-1002' } });
      expect(initCalls).toBe(2);
      expect(createCalls).toBe(2);
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });
});
