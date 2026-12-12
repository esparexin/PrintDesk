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

describe('Phase 06E customer upload validation and partial failure retry recovery', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://api.printdesk.test');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('validates supported PDF/image batches, duplicate filenames, size bounds, and Zod fields', () => {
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
    expect(queue[0]?.originalFilename).toBe('document.pdf');
    expect(queue[1]?.originalFilename).toBe('photo.jpg');
    expect(queue[2]?.originalFilename).toBe('photo.jpg');
    expect(queue[1]?.clientFileId).not.toBe(queue[2]?.clientFileId);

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

  it('recovers partial upload failures without re-uploading completed files or creating duplicate orders', async () => {
    const file1 = new File(['one'], 'page-1.pdf', { type: 'application/pdf' });
    const file2 = new File(['two'], 'page-2.png', { type: 'image/png' });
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

    let failSecondOnce = true;
    const uploadedIds: string[] = [];
    const transport = vi.fn(
      async ({
        grant,
        onProgress,
      }: Parameters<
        NonNullable<Parameters<typeof executeCustomerOrderSubmission>[0]['transport']>
      >[0]) => {
        uploadedIds.push(grant.clientFileId);
        onProgress?.(50);
        if (grant.clientFileId === items[1]?.clientFileId && failSecondOnce) {
          failSecondOnce = false;
          throw new ApiClientError(0, 'NETWORK_ERROR', 'Network error while uploading file.');
        }
        onProgress?.(100);
      },
    );

    let activeSession: ActiveUploadSession | null = null;
    const applyPatch = (id: string, patch: Partial<UploadQueueItem>) => {
      items = items.map((it) => (it.clientFileId === id ? { ...it, ...patch } : it));
    };
    const submitOnce = () =>
      executeCustomerOrderSubmission({
        shopSlug: 'lakshmi-prints',
        customerName: 'Kalyan',
        printInstructions: '2 copies, A4',
        expiryHours: 24,
        items,
        activeSession,
        signal: new AbortController().signal,
        transport,
        onPhaseChange: () => undefined,
        onSessionReady: (session) => {
          activeSession = session;
        },
        onFileUpdate: applyPatch,
      });

    const firstAttempt = await submitOnce();

    expect(firstAttempt.outcome).toBe('partial_failure');
    expect(initCalls).toBe(1);
    expect(createCalls).toBe(0);
    expect(items[0]?.status).toBe('uploaded');
    expect(items[1]?.status).toBe('failed');

    const retryAttempt = await submitOnce();

    expect(retryAttempt).toMatchObject({ outcome: 'success', order: { orderNumber: 'PD-1001' } });
    expect(initCalls).toBe(1);
    expect(createCalls).toBe(1);
    expect(uploadedIds).toEqual([
      items[0]!.clientFileId,
      items[1]!.clientFileId,
      items[1]!.clientFileId,
    ]);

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
