import {
  ASSET_SCAN_STATUSES,
  isAssetReadyForAccess,
  ORDER_ASSET_STAGES,
  type AssetScanStatus,
  type OrderAssetStage,
} from '@printdesk/contracts';
import {
  AppError,
  createForbiddenError,
  createServiceUnavailableError,
  createValidationError,
} from './errors.js';

const SAFE_SEGMENT = /^[a-zA-Z0-9_-]{1,64}$/;
const SAFE_PREFIX = /^[a-zA-Z0-9_-]{1,64}(?:\/[a-zA-Z0-9_-]{1,64})*$/;

export function assertSafeSegment(value: string, label: string): string {
  if (!SAFE_SEGMENT.test(value)) {
    throw createValidationError(`Invalid ${label} identifier`);
  }
  return value;
}

export function assertSafeS3Prefix(value: string): string {
  const trimmed = value.trim();
  if (!SAFE_PREFIX.test(trimmed) || trimmed.split('/').includes('branding')) {
    throw createValidationError('Invalid S3 storage prefix');
  }
  return trimmed;
}

export function buildShopBrandingPrefix(prefix: string, shopId: string): string {
  return `${assertSafeS3Prefix(prefix)}/shops/${assertSafeSegment(shopId, 'shopId')}/branding`;
}

export function buildShopBrandingUploadKey(
  prefix: string,
  shopId: string,
  stagingId: string,
): string {
  return `${buildStagingRootPrefix(prefix)}/shops/${assertSafeSegment(shopId, 'shopId')}/branding/${assertSafeSegment(stagingId, 'stagingId')}`;
}

export function buildShopBrandingAssetKey(prefix: string, shopId: string, assetId: string): string {
  return `${buildShopBrandingPrefix(prefix, shopId)}/${assertSafeSegment(assetId, 'assetId')}`;
}

/** Validates that a key targets strictly one shop's branding folder (promoted or staging). */
export function assertShopBrandingKey(
  prefix: string,
  shopId: string,
  key: string,
  allowStaging = false,
): string {
  const safePrefix = assertSafeS3Prefix(prefix);
  const safeShop = assertSafeSegment(shopId, 'shopId');
  const promotedHead = `${buildShopBrandingPrefix(safePrefix, safeShop)}/`;
  const stagingHead = `${buildStagingRootPrefix(safePrefix)}/shops/${safeShop}/branding/`;
  if (key.startsWith(promotedHead)) {
    assertSafeSegment(key.slice(promotedHead.length), 'assetId');
    return key;
  }
  if (allowStaging && key.startsWith(stagingHead)) {
    assertSafeSegment(key.slice(stagingHead.length), 'stagingId');
    return key;
  }
  throw createForbiddenError('Invalid shop branding storage key');
}

export function buildOrderRootPrefix(prefix: string, shopId: string, orderId: string): string {
  return `${assertSafeS3Prefix(prefix)}/shops/${assertSafeSegment(shopId, 'shopId')}/orders/${assertSafeSegment(orderId, 'orderId')}`;
}

export function buildStagingRootPrefix(prefix: string): string {
  return `${assertSafeS3Prefix(prefix)}/staging`;
}

export function buildTemporaryUploadKey(
  prefix: string,
  shopId: string,
  orderId: string,
  uploadId: string,
): string {
  return `${buildStagingRootPrefix(prefix)}/shops/${assertSafeSegment(shopId, 'shopId')}/orders/${assertSafeSegment(orderId, 'orderId')}/${assertSafeSegment(uploadId, 'uploadId')}`;
}

export function extractTemporaryUploadOrderId(
  prefix: string,
  shopId: string,
  stagingKey: string,
  uploadId: string,
): string | null {
  const head = `${buildStagingRootPrefix(prefix)}/shops/${assertSafeSegment(shopId, 'shopId')}/orders/`;
  const tail = `/${assertSafeSegment(uploadId, 'uploadId')}`;
  if (!stagingKey.startsWith(head) || !stagingKey.endsWith(tail)) return null;
  const orderId = stagingKey.slice(head.length, stagingKey.length - tail.length);
  return SAFE_SEGMENT.test(orderId) ? orderId : null;
}

export function isTemporaryUploadKey(prefix: string, key: string): boolean {
  const stagingPrefix = `${buildStagingRootPrefix(prefix)}/shops/`;
  if (!key.startsWith(stagingPrefix)) return false;
  const parts = key.slice(stagingPrefix.length).split('/');
  return (
    parts.length === 4 &&
    !parts.includes('branding') &&
    SAFE_SEGMENT.test(parts[0] ?? '') &&
    parts[1] === 'orders' &&
    SAFE_SEGMENT.test(parts[2] ?? '') &&
    SAFE_SEGMENT.test(parts[3] ?? '')
  );
}

export function buildOrderAssetKey(
  prefix: string,
  shopId: string,
  orderId: string,
  stage: OrderAssetStage,
  assetId: string,
): string {
  if (!ORDER_ASSET_STAGES.includes(stage)) {
    throw createValidationError('Invalid order asset stage');
  }
  return `${buildOrderRootPrefix(prefix, shopId, orderId)}/${stage}/${assertSafeSegment(assetId, 'assetId')}`;
}

/**
 * Validates that a mutable storage key stays within an order or staging scope and never touches branding.
 */
export function assertOrderStorageKey(prefix: string, key: string, allowStaging = false): string {
  const safePrefix = assertSafeS3Prefix(prefix);
  if (isTemporaryUploadKey(safePrefix, key)) {
    if (!allowStaging) {
      throw createForbiddenError('Temporary staging uploads cannot be streamed directly');
    }
    return key;
  }
  if (!key.startsWith(`${safePrefix}/shops/`)) {
    throw createForbiddenError('Storage key is outside the configured environment prefix');
  }
  const remainder = key.slice(safePrefix.length + 1).split('/');
  if (remainder.includes('branding')) {
    throw createForbiddenError('Permanent branding assets are isolated from order operations');
  }
  if (
    remainder.length !== 6 ||
    remainder[0] !== 'shops' ||
    remainder[2] !== 'orders' ||
    !SAFE_SEGMENT.test(remainder[1] ?? '') ||
    !SAFE_SEGMENT.test(remainder[3] ?? '') ||
    !ORDER_ASSET_STAGES.includes((remainder[4] ?? '') as OrderAssetStage) ||
    !SAFE_SEGMENT.test(remainder[5] ?? '')
  ) {
    throw createForbiddenError('Invalid order storage object key');
  }
  return key;
}

/**
 * Validates that a storage key strictly targets the isolated temporary staging prefix.
 */
export function assertStagingStorageKey(prefix: string, key: string): string {
  assertOrderStorageKey(prefix, key, true);
  if (!isTemporaryUploadKey(prefix, key)) {
    throw createValidationError('Operation requires an isolated temporary staging key');
  }
  return key;
}

export function assertOrderDeletionPrefix(prefix: string, orderPrefix: string): string {
  const safePrefix = assertSafeS3Prefix(prefix);
  const normalized = orderPrefix.endsWith('/') ? orderPrefix : `${orderPrefix}/`;
  const parts = normalized.slice(safePrefix.length + 1).split('/');
  if (
    !normalized.startsWith(`${safePrefix}/shops/`) ||
    parts.includes('branding') ||
    parts.length !== 5 ||
    parts[0] !== 'shops' ||
    parts[2] !== 'orders' ||
    !SAFE_SEGMENT.test(parts[1] ?? '') ||
    !SAFE_SEGMENT.test(parts[3] ?? '') ||
    parts[4] !== ''
  ) {
    throw createForbiddenError('Deletion prefix must target a single order scope');
  }
  return normalized;
}

/**
 * Enforces the order's immutable expiry timestamp before any upload, promotion, or stream access.
 */
export function assertAssetAccessAllowed(expiresAt: Date, now: Date = new Date()): void {
  if (Number.isNaN(expiresAt.getTime()) || now.getTime() >= expiresAt.getTime()) {
    throw createForbiddenError('Asset access is locked because the order has expired');
  }
}

export function assertAssetReadyForAccess(scanStatus: AssetScanStatus): void {
  if (!ASSET_SCAN_STATUSES.includes(scanStatus) || !isAssetReadyForAccess(scanStatus)) {
    throw createForbiddenError('Asset cannot be accessed before file verification succeeds');
  }
}

export function normalizeETag(tag: string | undefined): string {
  return (tag ?? '').trim().replace(/^"+|"+$/g, '');
}

export function matchesProviderError(
  error: unknown,
  httpStatus: number,
  ...names: string[]
): boolean {
  const errName = error instanceof Error ? error.name : '';
  const status =
    typeof error === 'object' && error !== null && '$metadata' in error
      ? (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode
      : undefined;
  return status === httpStatus || names.includes(errName);
}

export function mapS3ProviderFailure(context: string, error: unknown): AppError {
  if (error instanceof AppError) return error;
  return createServiceUnavailableError(context, 'Storage service temporarily unavailable', error);
}
