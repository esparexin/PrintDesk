import {
  EXTENSION_MIME_ALLOWLIST,
  FILE_UPLOAD_POLICY,
  isAssetReadyForAccess,
  isExtensionMatchingMimeType,
  type UserRole,
} from '@printdesk/contracts';
import {
  buildTemporaryUploadKey,
  createForbiddenError,
  createNotFoundError,
  createServiceUnavailableError,
  createValidationError,
  extractTemporaryUploadOrderId,
  type ExpectedUploadFileInput,
  type MongoOrderPersistence,
  type OrderFileRecord,
  type OrderRecord,
  type OrderStorageAdapter,
  type UploadSessionRecord,
} from '@printdesk/server-core';
import type { AuthRepositories, ShopRepositories } from '../repositories/interfaces.js';

const TAIL_VALIDATED_EXTENSIONS = new Set(['pdf', 'jpg', 'jpeg', 'jfif', 'png', 'gif']);

export interface VerifiedStagingFile {
  expected: ExpectedUploadFileInput;
  sizeBytes: number;
  eTag: string | null;
  versionId: string | null;
}

export const ORDER_S3_VERIFICATION_CONCURRENCY = 2;

async function verifySingleStagingFile(
  storage: OrderStorageAdapter,
  expected: ExpectedUploadFileInput,
  trackTotalBytes: (delta: number) => void,
): Promise<VerifiedStagingFile> {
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

  trackTotalBytes(head.size);

  const readRange = (start: number, end: number) =>
    storage.readStagingByteRange({
      key: expected.stagingKey,
      expectedETag: head.eTag,
      expectedVersionId: head.versionId,
      start,
      end,
    });
  let headBytes: Uint8Array;
  let tailBytes: Uint8Array;
  if (head.size <= 8192) {
    headBytes = await readRange(0, head.size - 1);
    tailBytes = headBytes;
  } else if (TAIL_VALIDATED_EXTENSIONS.has(expected.extension)) {
    [headBytes, tailBytes] = await Promise.all([
      readRange(0, 8191),
      readRange(head.size - 8192, head.size - 1),
    ]);
  } else {
    headBytes = await storage.readStagingByteRange({ ...rangeBinding, start: 0, end: 4095 });
    const detected = detectImageExtensionFromBytes(headBytes);
    tailBytes =
      detected && TAIL_VALIDATED_EXTENSIONS.has(detected)
        ? await storage.readStagingByteRange({
            ...rangeBinding,
            start: head.size - 2048,
            end: head.size - 1,
          })
        : headBytes;
  }
  if (headBytes.length === 0 || tailBytes.length === 0) {
    throw createServiceUnavailableError(
      'Staging object byte-range inspection returned empty payload',
      'Storage service temporarily unavailable',
    );
  }
  const sig = await verifyStagingFileStructure(
    {
      headBytes,
      tailBytes,
      totalSizeBytes: head.size,
      extension: expected.extension,
    },
    readRange,
  );
  if (!sig.valid) {
    await storage.deleteOrderAsset({ key: expected.stagingKey }).catch(() => undefined);
    throw createValidationError(sig.reason ?? 'Unsupported or corrupted file structure');
  }

  const resolvedExtension = sig.resolvedExtension ?? expected.extension;
  const resolvedMimeType =
    resolvedExtension === expected.extension
      ? expected.mimeType
      : (EXTENSION_MIME_ALLOWLIST[resolvedExtension][0] ?? expected.mimeType);

  return {
    expected: {
      ...expected,
      extension: resolvedExtension,
      mimeType: resolvedMimeType,
    },
    sizeBytes: head.size,
    eTag: head.eTag,
    versionId: head.versionId,
  };
}

/**
 * Verifies every expected staging object against S3 metadata, bounds, MIME rules, signature, and structure.
 */
export async function verifyStagingFilesForOrder(
  storage: OrderStorageAdapter,
  session: UploadSessionRecord,
): Promise<VerifiedStagingFile[]> {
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
  }

  const verified = new Array<VerifiedStagingFile>(session.expectedFiles.length);
  let totalBytes = 0;
  let nextIndex = 0;
  const trackTotalBytes = (delta: number) => {
    totalBytes += delta;
    if (totalBytes > FILE_UPLOAD_POLICY.maxTotalOrderBytes) {
      throw createValidationError('Combined order size exceeds the 150 MB limit');
    }
  };

  const runWorker = async () => {
    while (true) {
      const idx = nextIndex++;
      const expected = session.expectedFiles[idx];
      if (!expected) return;
      verified[idx] = await verifySingleStagingFile(storage, expected, trackTotalBytes);
    }
  };

  const workerCount = Math.min(ORDER_S3_VERIFICATION_CONCURRENCY, session.expectedFiles.length);
  if (workerCount > 0) {
    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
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
  preloadedOrder?: { order: OrderRecord; files: OrderFileRecord[] } | null,
): Promise<OrderFileRecord> {
  const scopedOrder = preloadedOrder ?? (await orders.findOrderByIdScoped(shopId, orderId));
  if (!scopedOrder) {
    throw createNotFoundError('Order not found');
  }
  if (now >= scopedOrder.order.expiresAt || scopedOrder.order.storageCleanupStatus === 'VERIFIED') {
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

export interface VerifiedShopActor {
  isActiveUser: boolean;
  hasActiveMembership: boolean;
  role: UserRole | null;
}

/** Resolves live user, shop, and membership state for shop-scoped file access or download. */
export async function resolveActiveShopMembership(input: {
  shopId: string;
  actorUserId: string;
  fallbackRole?: UserRole | undefined;
  verifiedActor?: VerifiedShopActor | undefined;
  authRepos?: Pick<AuthRepositories, 'findUserById'> | undefined;
  shopRepos?: Pick<ShopRepositories, 'findShopById' | 'findMembership'> | undefined;
}): Promise<VerifiedShopActor> {
  if (input.verifiedActor) {
    return input.verifiedActor;
  }
  if (!input.authRepos || !input.shopRepos) {
    return {
      isActiveUser: true,
      hasActiveMembership: Boolean(input.fallbackRole),
      role: input.fallbackRole ?? null,
    };
  }
  const [user, shop, membership] = await Promise.all([
    input.authRepos.findUserById(input.actorUserId),
    input.shopRepos.findShopById(input.shopId),
    input.shopRepos.findMembership(input.shopId, input.actorUserId),
  ]);
  return {
    isActiveUser: Boolean(user?.isActive),
    hasActiveMembership: Boolean(shop?.isActive && membership?.isActive),
    role: membership?.isActive ? membership.role : null,
  };
}
