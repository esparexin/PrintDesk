import { GetObjectTaggingCommand, type S3Client } from '@aws-sdk/client-s3';
import type { S3Env } from './env.js';
import { createConflictError, createValidationError } from './errors.js';
import { createS3Client } from './s3Inspection.js';
import {
  assertOrderStorageKey,
  assertSafeS3Prefix,
  mapS3ProviderFailure,
  matchesProviderError,
  normalizeETag,
} from './s3Keys.js';

export const GUARDDUTY_SCAN_TAG_KEY = 'GuardDutyMalwareScanStatus';

export const GUARDDUTY_SCAN_TAG_VALUES = [
  'NO_THREATS_FOUND',
  'THREATS_FOUND',
  'UNSUPPORTED',
  'ACCESS_DENIED',
  'FAILED',
] as const;

export type GuardDutyScanTagValue = (typeof GUARDDUTY_SCAN_TAG_VALUES)[number];

export type MalwareScanVerdict =
  | { status: 'CLEAN' }
  | { status: 'INFECTED'; reason: string }
  | { status: 'UNSUPPORTED'; reason: string }
  | { status: 'INCONCLUSIVE'; reason: string }
  | { status: 'RETRYABLE_ERROR'; reason: string };

export interface InspectGuardDutyScanInput {
  stagingKey: string;
  eTag: string;
  versionId: string | null;
}

export interface GuardDutyInspectorOptions {
  client?: S3Client;
}

const GUARDDUTY_TAG_VERDICTS: Record<GuardDutyScanTagValue, MalwareScanVerdict> = {
  NO_THREATS_FOUND: { status: 'CLEAN' },
  THREATS_FOUND: {
    status: 'INFECTED',
    reason: 'AWS GuardDuty detected malware in staged file',
  },
  UNSUPPORTED: {
    status: 'UNSUPPORTED',
    reason: 'AWS GuardDuty cannot scan this file format, size, or encryption',
  },
  ACCESS_DENIED: {
    status: 'INCONCLUSIVE',
    reason: 'AWS GuardDuty lacked S3 permissions to scan staged file',
  },
  FAILED: {
    status: 'INCONCLUSIVE',
    reason: 'AWS GuardDuty malware scan failed for staged file',
  },
};

/**
 * Maps official GuardDuty S3 malware tag values onto fail-closed scanner verdicts.
 */
export function mapGuardDutyScanTagValue(rawValue: string | undefined): MalwareScanVerdict {
  const trimmed = rawValue?.trim();
  if (!trimmed) {
    return { status: 'RETRYABLE_ERROR', reason: 'GuardDuty malware scan result pending' };
  }
  if (trimmed in GUARDDUTY_TAG_VERDICTS) {
    return GUARDDUTY_TAG_VERDICTS[trimmed as GuardDutyScanTagValue];
  }
  return { status: 'INCONCLUSIVE', reason: 'Unexpected GuardDuty malware scan status tag' };
}

/**
 * Reads the GuardDuty S3 malware scan tag for a temporary staging object bound to VersionId/ETag.
 */
export function createGuardDutyS3Inspector(env: S3Env, options: GuardDutyInspectorOptions = {}) {
  const rootPrefix = assertSafeS3Prefix(env.prefix);
  const client = createS3Client(env, options.client);

  async function inspectStagingScanTag(
    input: InspectGuardDutyScanInput,
  ): Promise<MalwareScanVerdict> {
    assertOrderStorageKey(rootPrefix, input.stagingKey, true);
    if (!input.stagingKey.includes('/staging/')) {
      throw createValidationError('GuardDuty inspection requires a temporary staging key');
    }
    if (!normalizeETag(input.eTag)) {
      throw createValidationError('Staged object ETag is required for GuardDuty inspection');
    }

    try {
      const response = await client.send(
        new GetObjectTaggingCommand({
          Bucket: env.bucketName,
          Key: input.stagingKey,
          ...(input.versionId ? { VersionId: input.versionId } : {}),
        }),
      );
      if (input.versionId && response.VersionId && response.VersionId !== input.versionId) {
        throw createConflictError('Staged object VersionId changed during GuardDuty inspection');
      }
      const matches = (response.TagSet ?? []).filter((tag) => tag.Key === GUARDDUTY_SCAN_TAG_KEY);
      if (matches.length > 1) {
        return { status: 'INCONCLUSIVE', reason: 'Multiple GuardDuty scan tags found on object' };
      }
      return mapGuardDutyScanTagValue(matches[0]?.Value);
    } catch (error) {
      if (matchesProviderError(error, 404, 'NoSuchKey', 'NoSuchVersion', 'NotFound')) {
        throw createConflictError('Staged object version disappeared during GuardDuty scan check');
      }
      if (matchesProviderError(error, 404, 'NoSuchTagSet')) {
        return { status: 'RETRYABLE_ERROR', reason: 'GuardDuty malware scan result pending' };
      }
      throw mapS3ProviderFailure('GuardDuty S3 scan tag inspection failed', error);
    }
  }

  return { rootPrefix, inspectStagingScanTag };
}

export type GuardDutyS3Inspector = ReturnType<typeof createGuardDutyS3Inspector>;
