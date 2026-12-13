import {
  EXTENSION_MIME_ALLOWLIST,
  FILE_UPLOAD_POLICY,
  isAssetReadyForAccess,
  isExtensionMatchingMimeType,
} from '@printdesk/contracts';
import {
  buildTemporaryUploadKey,
  createForbiddenError,
  createNotFoundError,
  createValidationError,
  extractTemporaryUploadOrderId,
  type ExpectedUploadFileInput,
  type MongoOrderPersistence,
  type OrderFileRecord,
  type OrderStorageAdapter,
  type UploadSessionRecord,
} from '@printdesk/server-core';
import { verifyUploadedFileStructure } from './fileStructure.js';

export interface VerifiedStagingFile {
  expected: ExpectedUploadFileInput;
  sizeBytes: number;
  eTag: string | null;
  versionId: string | null;
}

/**
 * Verifies every expected staging object against S3 metadata, bounds, MIME rules, signature, and structure.
 */
export async function verifyStagingFilesForOrder(
  storage: OrderStorageAdapter,
  session: UploadSessionRecord,
): Promise<VerifiedStagingFile[]> {
  const verified: VerifiedStagingFile[] = [];
  let totalBytes = 0;

  for (const expected of session.expectedFiles) {
    const stagingOrderId = extractTemporaryUploadOrderId(
      storage.rootPrefix,
      session.shopId,
      expected.stagingKey,
      expected.uploadId,
    );
    if (
      !stagingOrderId ||
      buildTemporaryUploadKey(
        storage.rootPrefix,
        session.shopId,
        stagingOrderId,
        expected.uploadId,
      ) !== expected.stagingKey
    ) {
      throw createForbiddenError('Invalid staging key for shop upload session');
    }
    if (!isExtensionMatchingMimeType(expected.extension, expected.mimeType)) {
      throw createValidationError('File MIME type does not match its extension');
    }

    const head = await storage.headOrderAsset({ key: expected.stagingKey });
    if (!head.exists || head.size === null) {
      throw createNotFoundError(
        `Uploaded file "${expected.originalFilename}" was not found in temporary storage`,
      );
    }
    if (head.size < FILE_UPLOAD_POLICY.minBytes) {
      throw createValidationError(`Uploaded file "${expected.originalFilename}" is empty`);
    }
    if (head.size > FILE_UPLOAD_POLICY.maxFileSizeBytes) {
      throw createValidationError(
        `Uploaded file "${expected.originalFilename}" exceeds the 50 MB limit`,
      );
    }

    totalBytes += head.size;
    if (totalBytes > FILE_UPLOAD_POLICY.maxTotalOrderBytes) {
      throw createValidationError('Combined order size exceeds the 150 MB limit');
    }

    const rangeBinding = {
      key: expected.stagingKey,
      expectedETag: head.eTag,
      expectedVersionId: head.versionId,
    };
    const headBytes =
      head.size <= 8192
        ? await storage.readStagingByteRange({ ...rangeBinding, start: 0, end: head.size - 1 })
        : await storage.readStagingByteRange({ ...rangeBinding, start: 0, end: 4095 });
    const tailBytes =
      head.size <= 8192
        ? headBytes
        : await storage.readStagingByteRange({
            ...rangeBinding,
            start: head.size - 2048,
            end: head.size - 1,
          });
    const sig = verifyUploadedFileStructure({
      headBytes,
      tailBytes,
      totalSizeBytes: head.size,
      extension: expected.extension,
    });
    if (!sig.valid) {
      await storage.deleteOrderAsset({ key: expected.stagingKey }).catch(() => undefined);
      throw createValidationError(sig.reason ?? 'Unsupported or corrupted file structure');
    }

    const resolvedExtension = sig.resolvedExtension ?? expected.extension;
    const resolvedMimeType =
      resolvedExtension === expected.extension
        ? expected.mimeType
        : (EXTENSION_MIME_ALLOWLIST[resolvedExtension][0] ?? expected.mimeType);

    verified.push({
      expected: {
        ...expected,
        extension: resolvedExtension,
        mimeType: resolvedMimeType,
      },
      sizeBytes: head.size,
      eTag: head.eTag,
      versionId: head.versionId,
    });
  }

  return verified;
}

/**
 * Verifies expiry and file verification state before any operator preview or download.
 */
export async function assertOrderFileReadyAndUnexpired(
  orders: MongoOrderPersistence['orders'],
  shopId: string,
  orderId: string,
  fileId: string,
  now: Date,
): Promise<OrderFileRecord> {
  const scopedOrder = await orders.findOrderByIdScoped(shopId, orderId);
  if (!scopedOrder) {
    throw createNotFoundError('Order not found');
  }
  if (now >= scopedOrder.order.expiresAt) {
    throw createForbiddenError('Order files have expired and are no longer accessible');
  }
  const file = scopedOrder.files.find((item) => item.id === fileId);
  if (!file) {
    throw createNotFoundError('Order file not found');
  }
  if (!isAssetReadyForAccess(file.scanStatus)) {
    throw createForbiddenError('File cannot be accessed before security verification succeeds');
  }
  return file;
}
