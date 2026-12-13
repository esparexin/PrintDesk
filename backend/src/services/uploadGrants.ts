import { randomUUID } from 'node:crypto';
import {
  FILE_UPLOAD_POLICY,
  extractSupportedFileExtension,
  type InitUploadGrantDto,
  type InitUploadSessionInput,
} from '@printdesk/contracts';
import {
  buildTemporaryUploadKey,
  createConflictError,
  createValidationError,
  extractTemporaryUploadOrderId,
  hashOpaqueToken,
  type ExpectedUploadFileInput,
  type OrderStorageAdapter,
  type UploadSessionRecord,
} from '@printdesk/server-core';

export function buildCandidateUploadFiles(
  rootPrefix: string,
  shopId: string,
  files: InitUploadSessionInput['files'],
): ExpectedUploadFileInput[] {
  const stagingBatchId = `stg_${randomUUID()}`;
  return files.map((file) => {
    const extension = extractSupportedFileExtension(file.originalFilename);
    if (!extension) {
      throw createValidationError('Unsupported file extension');
    }
    const uploadId = `up_${randomUUID()}`;
    return {
      clientFileId: file.clientFileId,
      uploadId,
      assetId: `as_${randomUUID()}`,
      originalFilename: file.originalFilename,
      extension,
      mimeType: file.mimeType,
      declaredSizeBytes: file.sizeBytes,
      stagingKey: buildTemporaryUploadKey(rootPrefix, shopId, stagingBatchId, uploadId),
    };
  });
}

export function buildUploadSessionFingerprint(
  shopId: string,
  input: InitUploadSessionInput,
): string {
  return hashOpaqueToken(
    JSON.stringify({
      shopId,
      customerName: input.customerName,
      printInstructions: input.printInstructions,
      expiryHours: input.expiryHours,
      downloadAuthorized: input.downloadAuthorized,
      files: input.files.map((file) => ({
        originalFilename: file.originalFilename,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
      })),
    }),
  );
}

/**
 * Generates short-lived presigned staging PUT URLs bounded by remaining upload session lifetime.
 */
export async function issuePresignedUploadGrants(
  storage: OrderStorageAdapter,
  shopId: string,
  session: UploadSessionRecord,
  now: Date,
): Promise<InitUploadGrantDto[]> {
  const remainingSeconds = Math.max(
    1,
    Math.floor((session.expiresAt.getTime() - now.getTime()) / 1000),
  );
  const ttlSeconds = Math.min(
    FILE_UPLOAD_POLICY.defaultPresignedUploadTtlSeconds,
    remainingSeconds,
  );
  const grants: InitUploadGrantDto[] = [];

  for (const expected of session.expectedFiles) {
    const stagingOrderId = extractTemporaryUploadOrderId(
      storage.rootPrefix,
      shopId,
      expected.stagingKey,
      expected.uploadId,
    );
    if (!stagingOrderId) {
      throw createConflictError('Corrupted upload session staging reference');
    }
    const presigned = await storage.createPresignedUpload({
      shopId,
      orderId: stagingOrderId,
      uploadId: expected.uploadId,
      contentType: expected.mimeType,
      contentLengthBytes: expected.declaredSizeBytes,
      ttlSeconds,
      now,
    });
    grants.push({
      clientFileId: expected.clientFileId,
      uploadId: expected.uploadId,
      uploadUrl: presigned.uploadUrl,
      expiresInSeconds: presigned.expiresInSeconds,
      requiredHeaders: presigned.requiredHeaders,
    });
  }
  return grants;
}
