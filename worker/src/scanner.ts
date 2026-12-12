import type { SupportedUploadMimeType, TargetV1FileExtension } from '@printdesk/contracts';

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

export type MalwareScanVerdict =
  | { status: 'CLEAN' }
  | { status: 'INFECTED'; reason: string }
  | { status: 'UNSUPPORTED'; reason: string }
  | { status: 'INCONCLUSIVE'; reason: string }
  | { status: 'RETRYABLE_ERROR'; reason: string };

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
