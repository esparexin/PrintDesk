import { GetObjectTaggingCommand, S3Client } from '@aws-sdk/client-s3';
import { describe, expect, it, vi } from 'vitest';
import {
  GUARDDUTY_SCAN_TAG_KEY,
  createGuardDutyS3Inspector,
  mapGuardDutyScanTagValue,
} from '../index.js';

const S3_ENV = {
  region: 'ap-south-1',
  bucketName: 'printdesk-private-test',
  prefix: 'printdesk/development',
  accessKeyId: undefined,
  secretAccessKey: undefined,
};

const makeInspector = (send: ReturnType<typeof vi.fn>) =>
  createGuardDutyS3Inspector(S3_ENV, { client: { send } as unknown as S3Client });

describe('GuardDuty Malware Protection S3 inspection', () => {
  it('maps all official GuardDuty tag values, missing tags, and unknown values fail-closed', () => {
    expect(mapGuardDutyScanTagValue('NO_THREATS_FOUND')).toEqual({ status: 'CLEAN' });
    expect(mapGuardDutyScanTagValue('THREATS_FOUND').status).toBe('INFECTED');
    expect(mapGuardDutyScanTagValue('UNSUPPORTED').status).toBe('UNSUPPORTED');
    expect(mapGuardDutyScanTagValue('ACCESS_DENIED').status).toBe('INCONCLUSIVE');
    expect(mapGuardDutyScanTagValue('FAILED').status).toBe('INCONCLUSIVE');
    expect(mapGuardDutyScanTagValue(undefined).status).toBe('RETRYABLE_ERROR');
    expect(mapGuardDutyScanTagValue('').status).toBe('RETRYABLE_ERROR');
    expect(mapGuardDutyScanTagValue('TAMPERED_VALUE').status).toBe('INCONCLUSIVE');
  });

  it('binds GetObjectTagging to VersionId and rejects non-staging, branding, duplicate tags, or version mismatches', async () => {
    const sent: GetObjectTaggingCommand[] = [];
    const inspector = makeInspector(
      vi.fn(async (cmd: unknown) => {
        if (cmd instanceof GetObjectTaggingCommand) {
          sent.push(cmd);
          if (cmd.input.VersionId === 'ver-mutated') {
            return { VersionId: 'ver-other', TagSet: [] };
          }
          if (cmd.input.Key?.includes('up_dup')) {
            return {
              VersionId: 'ver-1',
              TagSet: [
                { Key: GUARDDUTY_SCAN_TAG_KEY, Value: 'NO_THREATS_FOUND' },
                { Key: GUARDDUTY_SCAN_TAG_KEY, Value: 'THREATS_FOUND' },
              ],
            };
          }
          return {
            VersionId: 'ver-1',
            TagSet: [{ Key: GUARDDUTY_SCAN_TAG_KEY, Value: 'NO_THREATS_FOUND' }],
          };
        }
        return {};
      }),
    );

    const stagingKey = 'printdesk/development/shops/shop_1/orders/ord_1/staging/up_1';
    expect(
      await inspector.inspectStagingScanTag({ stagingKey, eTag: 'etag-1', versionId: 'ver-1' }),
    ).toEqual({ status: 'CLEAN' });
    expect(sent[0]?.input.VersionId).toBe('ver-1');

    // Duplicate tags fail-closed
    const dupKey = 'printdesk/development/shops/shop_1/orders/ord_1/staging/up_dup';
    expect(
      (
        await inspector.inspectStagingScanTag({
          stagingKey: dupKey,
          eTag: 'etag-1',
          versionId: 'ver-1',
        })
      ).status,
    ).toBe('INCONCLUSIVE');

    // Version swap rejects with CONFLICT
    await expect(
      inspector.inspectStagingScanTag({ stagingKey, eTag: 'etag-1', versionId: 'ver-mutated' }),
    ).rejects.toMatchObject({ code: 'CONFLICT', statusCode: 409 });

    // Non-staging & branding paths rejected
    await expect(
      inspector.inspectStagingScanTag({
        stagingKey: 'printdesk/development/shops/shop_1/orders/ord_1/originals/as_1',
        eTag: 'etag-1',
        versionId: 'ver-1',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', statusCode: 400 });

    await expect(
      inspector.inspectStagingScanTag({
        stagingKey: 'printdesk/development/shops/shop_1/branding/logo.svg',
        eTag: 'etag-1',
        versionId: 'ver-1',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', statusCode: 403 });
  });

  it('handles missing staging versions as conflict and transient S3 failures as retryable', async () => {
    const notFound = Object.assign(new Error('NoSuchVersion'), {
      name: 'NoSuchVersion',
      $metadata: { httpStatusCode: 404 },
    });
    const unavailable = Object.assign(new Error('SlowDown'), {
      name: 'SlowDown',
      $metadata: { httpStatusCode: 503 },
    });

    const inspectorMissing = makeInspector(vi.fn(async () => Promise.reject(notFound)));
    await expect(
      inspectorMissing.inspectStagingScanTag({
        stagingKey: 'printdesk/development/shops/shop_1/orders/ord_1/staging/up_1',
        eTag: 'etag-1',
        versionId: 'ver-1',
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT', statusCode: 409 });

    const inspectorSlow = makeInspector(vi.fn(async () => Promise.reject(unavailable)));
    await expect(
      inspectorSlow.inspectStagingScanTag({
        stagingKey: 'printdesk/development/shops/shop_1/orders/ord_1/staging/up_1',
        eTag: 'etag-1',
        versionId: 'ver-1',
      }),
    ).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE', statusCode: 503 });
  });
});
