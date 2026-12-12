import type { SupportedUploadMimeType, TargetV1FileExtension } from '@printdesk/contracts';
import type { GuardDutyS3Inspector, MalwareScanVerdict } from '@printdesk/server-core';

export type { MalwareScanVerdict } from '@printdesk/server-core';

export interface ScanStagedObjectInput {
  shopId: string;
  orderId: string;
  fileId: string;
  assetId: string;
  stagingKey: string;
  eTag: string;
  versionId: string | null;
  mimeType: SupportedUploadMimeType;
  extension: TargetV1FileExtension;
  sizeBytes: number;
}

export interface MalwareScanner {
  readonly providerName: string;
  scanStagedObject(input: ScanStagedObjectInput): Promise<MalwareScanVerdict>;
}

/**
 * Safe default scanner used before an external provider is selected and activated.
 * Never approves or promotes files as CLEAN without a real scan verdict.
 */
export function createUnconfiguredMalwareScanner(): MalwareScanner {
  return {
    providerName: 'unconfigured',
    async scanStagedObject() {
      return {
        status: 'RETRYABLE_ERROR',
        reason: 'Malware scanner provider is not configured yet',
      };
    },
  };
}

/**
 * GuardDuty S3 malware scanner adapter reading version-bound S3 scan tags via server-core.
 */
export function createGuardDutyMalwareScanner(inspector: GuardDutyS3Inspector): MalwareScanner {
  return {
    providerName: 'guardduty_s3',
    async scanStagedObject(input) {
      return inspector.inspectStagingScanTag({
        stagingKey: input.stagingKey,
        eTag: input.eTag,
        versionId: input.versionId,
      });
    },
  };
}
