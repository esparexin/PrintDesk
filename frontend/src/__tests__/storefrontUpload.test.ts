import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '../lib/apiClient';
import { validateCandidateFileSelection, validateCustomerOrderForm } from '../lib/orderFormatting';
import { executeCustomerOrderSubmission } from '../lib/submitCustomerOrder';
import {
  buildCustomerOrderFingerprint,
  createUploadQueueItems,
  isReusableUploadSession,
  type ActiveUploadSession,
  type UploadQueueItem,
} from '../lib/uploadQueueState';
import {
  classifyUploadFailure,
  computeOverallTransferProgress,
  formatFailureMessage,
  getCustomerUploadCtaLabel,
  toQueueProgressPatch,
} from '../lib/uploadUiState';

function mockSessionResponse(items: readonly UploadQueueItem[]) {
  return new Response(
    JSON.stringify({
      uploadSessionId: 'sess_1',
      expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      grants: items.map((item, idx) => ({
        clientFileId: item.clientFileId,
        uploadId: `up_${idx + 1}`,
        uploadUrl: `https://s3.invalid/upload/${item.clientFileId}`,
        expiresInSeconds: 120,
        requiredHeaders: { 'content-type': item.mimeType },
      })),
    }),
    { status: 200 },
  );
}

describe('Phase 06E customer upload validation, real byte progress, and recovery states', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://api.printdesk.test');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('validates supported PDF/image batches, duplicate filenames, Unicode text, and Zod fields', () => {
    const pdf = new File(['%PDF-1.4'], 'document.pdf', { type: 'application/pdf' });
    const dupA = new File(['img1'], 'photo.jpg', { type: '' });
    const dupB = new File(['img2'], 'photo.jpg', { type: 'image/jpeg' });
    const unsupported = new File(['zip'], 'archive.zip', { type: 'application/zip' });
    const emptyFile = new File([], 'blank.png', { type: 'image/png' });

    const batch = validateCandidateFileSelection([pdf, dupA, dupB, unsupported, emptyFile], 0, 0);
    expect(batch.accepted).toHaveLength(3);
    expect(batch.accepted[1]?.mimeType).toBe('image/jpeg');
    expect(batch.rejectedReasons).toHaveLength(2);

    const queue = createUploadQueueItems(batch.accepted);
    expect(queue[1]?.clientFileId).not.toBe(queue[2]?.clientFileId);

    const unicodeForm = validateCustomerOrderForm({
      customerName: 'కళ్యాణ్ రావు',
      printInstructions: 'రెండు కాపీలు A4',
      expiryHours: 24,
      idempotencyKey: 'validation_placeholder_key',
      files: [
        {
          clientFileId: 'c1',
          originalFilename: 'doc.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 10,
        },
      ],
    });
    expect(unicodeForm.success).toBe(true);

    const invalidForm = validateCustomerOrderForm({
      customerName: '   ',
      printInstructions: '',
      expiryHours: 24,
      idempotencyKey: 'validation_placeholder_key',
      files: [],
    });
    expect(invalidForm.success).toBe(false);
    if (!invalidForm.success) {
      expect(invalidForm.fieldErrors['customerName']).toBe('Please enter your name.');
      expect(invalidForm.fieldErrors['files']).toBe('Select at least one PDF or photo to print.');
    }
  });

  it('computes real byte-weighted overall progress, indeterminate fallback, and CTA labels', () => {
    const f1 = new File([new Uint8Array(100)], 'a.pdf', { type: 'application/pdf' });
    const f2 = new File([new Uint8Array(300)], 'b.png', { type: 'image/png' });
    const items = createUploadQueueItems([
      { file: f1, mimeType: 'application/pdf' },
      { file: f2, mimeType: 'image/png' },
    ]);

    items[0] = { ...items[0]!, status: 'uploaded', uploadedBytes: 100, progressPercent: 100 };
    items[1] = {
      ...items[1]!,
      status: 'uploading',
      ...toQueueProgressPatch(300, { loadedBytes: 100, totalBytes: 300, lengthComputable: true }),
    };

    const summary = computeOverallTransferProgress(items);
    expect(summary.percent).toBe(50);
    expect(summary.activeStep).toBe(2);
    expect(getCustomerUploadCtaLabel('uploading', summary)).toBe('Uploading 2 of 2 · 50%');
    expect(getCustomerUploadCtaLabel('validating', summary)).toBe('Checking files…');
    expect(getCustomerUploadCtaLabel('creating_order', summary)).toBe('Sending request…');

    items[1] = {
      ...items[1]!,
      ...toQueueProgressPatch(300, { loadedBytes: 120, totalBytes: 0, lengthComputable: false }),
    };
    const indeterminate = computeOverallTransferProgress(items);
    expect(indeterminate.percent).toBeNull();
    expect(getCustomerUploadCtaLabel('uploading', indeterminate)).toBe('Uploading 2 of 2…');
  });

  it('recovers partial failures, handles intentional cancellation, and resets expired grants', async () => {
    const file1 = new File(['%PDF-1.4\n'], 'page-1.pdf', { type: 'application/pdf' });
    const file2 = new File([Buffer.from('89504e470d0a1a0a', 'hex')], 'page-2.png');
    let items: UploadQueueItem[] = createUploadQueueItems([
      { file: file1, mimeType: 'application/pdf' },
      { file: file2, mimeType: 'image/png' },
    ]);

    let initCalls = 0;
    let createCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/uploads/init')) {
        initCalls += 1;
        return mockSessionResponse(items);
      }
      if (url.includes('/orders')) {
        createCalls += 1;
        return new Response(
          JSON.stringify({
            orderNumber: 'PD-1001',
            status: 'RECEIVED',
            trackingToken: 't'.repeat(40),
            trackingPath: `/track/${'t'.repeat(40)}`,
            expiresAt: '2026-12-13T10:00:00.000Z',
            filesCount: 2,
          }),
          { status: 201 },
        );
      }
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    let mode: 'fail_second' | 'abort_second' | 'ok' = 'fail_second';
    const controller = new AbortController();
    const uploadedIds: string[] = [];
    const transport = vi.fn(
      async ({
        grant,
        onProgress,
      }: Parameters<
        NonNullable<Parameters<typeof executeCustomerOrderSubmission>[0]['transport']>
      >[0]) => {
        uploadedIds.push(grant.clientFileId);
        onProgress?.({ loadedBytes: 1, totalBytes: 2, lengthComputable: true });
        if (grant.clientFileId === items[1]?.clientFileId && mode === 'fail_second') {
          throw new ApiClientError(0, 'TIMEOUT', 'File upload timed out. Please retry.');
        }
        if (grant.clientFileId === items[1]?.clientFileId && mode === 'abort_second') {
          controller.abort();
          throw new ApiClientError(0, 'ABORTED', 'Upload cancelled.');
        }
        onProgress?.({ loadedBytes: 2, totalBytes: 2, lengthComputable: true });
      },
    );

    let activeSession: ActiveUploadSession | null = null;
    const runAttempt = (signal: AbortSignal) =>
      executeCustomerOrderSubmission({
        shopSlug: 'lakshmi-prints',
        customerName: 'Kalyan',
        printInstructions: '2 copies, A4',
        expiryHours: 24,
        items,
        activeSession,
        signal,
        transport,
        onPhaseChange: () => undefined,
        onSessionReady: (session) => {
          activeSession = session;
        },
        onSessionExpired: () => {
          activeSession = null;
        },
        onFileUpdate: (id, patch) => {
          items = items.map((it) => (it.clientFileId === id ? { ...it, ...patch } : it));
        },
      });

    const firstAttempt = await runAttempt(new AbortController().signal);
    expect(firstAttempt).toMatchObject({ outcome: 'partial_failure', failureKind: 'timeout' });
    expect(items[0]?.status).toBe('uploaded');
    expect(items[1]?.status).toBe('failed');
    expect(
      getCustomerUploadCtaLabel('partial_failure', computeOverallTransferProgress(items)),
    ).toBe('Retry 1 Failed File');

    mode = 'abort_second';
    const abortedAttempt = await runAttempt(controller.signal);
    expect(abortedAttempt.outcome).toBe('aborted');
    expect(items[0]?.status).toBe('uploaded');
    expect(items[1]?.status).toBe('ready');

    mode = 'ok';
    const retryAttempt = await runAttempt(new AbortController().signal);
    expect(retryAttempt).toMatchObject({ outcome: 'success', order: { orderNumber: 'PD-1001' } });
    expect(initCalls).toBe(1);
    expect(createCalls).toBe(1);
    expect(uploadedIds).toEqual([
      items[0]!.clientFileId,
      items[1]!.clientFileId,
      items[1]!.clientFileId,
      items[1]!.clientFileId,
    ]);

    for (const [status, code, expectedKind] of [
      [0, 'OFFLINE', 'offline'],
      [410, 'EXPIRED', 'expired'],
      [401, 'UNAUTHORIZED', 'unauthorized'],
      [403, 'FORBIDDEN', 'forbidden'],
      [503, 'SERVICE_UNAVAILABLE', 'service_unavailable'],
    ] as const) {
      expect(classifyUploadFailure(new ApiClientError(status, code, 'Msg'))).toBe(expectedKind);
    }
    const disabledErr = new ApiClientError(503, 'SERVICE_UNAVAILABLE', 'Uploads disabled');
    expect(formatFailureMessage(disabledErr, 'Fallback')).toBe('Uploads disabled');

    const modifiedFp = buildCustomerOrderFingerprint({
      shopSlug: 'lakshmi-prints',
      customerName: 'Ravi',
      printInstructions: '2 copies, A4',
      expiryHours: 24,
      items,
    });
    expect(isReusableUploadSession(activeSession, modifiedFp)).toBe(false);
  });
});
