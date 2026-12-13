import { S3Client } from '@aws-sdk/client-s3';
import { describe, expect, it } from 'vitest';
import { createS3StorageAdapter } from '../index.js';
import { createS3Client } from '../s3Inspection.js';

const TEST_S3_ENV = {
  region: 'ap-south-1',
  bucketName: 'printdesk-private-test',
  prefix: 'printdesk/production',
  accessKeyId: 'test-access-key-id',
  secretAccessKey: 'test-secret-access-key',
};

describe('server-core presigned upload URL generation', () => {
  it('configures centralized S3Client with WHEN_REQUIRED request checksum calculation', async () => {
    const client = createS3Client(TEST_S3_ENV);
    expect(await client.config.requestChecksumCalculation()).toBe('WHEN_REQUIRED');

    const injected = new S3Client({ region: 'ap-south-1' });
    expect(createS3Client(TEST_S3_ENV, injected)).toBe(injected);
  });

  it('omits empty-body CRC32 checksum query params while preserving conditional headers for PDF and image uploads', async () => {
    const adapter = createS3StorageAdapter(TEST_S3_ENV);
    const now = new Date('2026-12-13T10:00:00.000Z');

    for (const sample of [
      { uploadId: 'up_pdf_1', contentType: 'application/pdf', contentLengthBytes: 24_576 },
      { uploadId: 'up_img_1', contentType: 'image/jpeg', contentLengthBytes: 18_432 },
    ]) {
      const grant = await adapter.createPresignedUpload({
        shopId: 'shop_1',
        orderId: 'stg_batch_1',
        uploadId: sample.uploadId,
        contentType: sample.contentType,
        contentLengthBytes: sample.contentLengthBytes,
        ttlSeconds: 120,
        now,
      });

      const parsed = new URL(grant.uploadUrl);
      const signedHeaders = (parsed.searchParams.get('X-Amz-SignedHeaders') ?? '').split(';');

      expect(parsed.origin).toBe('https://printdesk-private-test.s3.ap-south-1.amazonaws.com');
      expect(parsed.pathname).toBe(
        `/printdesk/production/staging/shops/shop_1/orders/stg_batch_1/${sample.uploadId}`,
      );
      expect(parsed.searchParams.get('x-amz-checksum-crc32')).toBeNull();
      expect(parsed.searchParams.get('x-amz-sdk-checksum-algorithm')).toBeNull();
      expect(parsed.searchParams.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256');
      expect(parsed.searchParams.get('X-Amz-Expires')).toBe('120');
      expect(parsed.searchParams.get('x-id')).toBe('PutObject');
      expect(signedHeaders).toContain('if-none-match');
      expect(signedHeaders).toContain('content-length');
      expect(signedHeaders).toContain('host');
      expect(grant.requiredHeaders).toEqual({
        'content-type': sample.contentType,
        'if-none-match': '*',
      });
    }
  });
});
