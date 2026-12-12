import {
  ASSET_SCAN_STATUSES,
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

export function buildOrderRootPrefix(prefix: string, shopId: string, orderId: string): string {
  return `${assertSafeS3Prefix(prefix)}/shops/${assertSafeSegment(shopId, 'shopId')}/orders/${assertSafeSegment(orderId, 'orderId')}`;
}

export function buildTemporaryUploadKey(
  prefix: string,
  shopId: string,
  orderId: string,
  uploadId: string,
): string {
  return `${buildOrderRootPrefix(prefix, shopId, orderId)}/staging/${assertSafeSegment(uploadId, 'uploadId')}`;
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
 * Validates that a mutable storage key stays within an order scope and never touches branding.
 */
export function assertOrderStorageKey(prefix: string, key: string, allowStaging = false): string {
  const safePrefix = assertSafeS3Prefix(prefix);
  if (!key.startsWith(`${safePrefix}/shops/`)) {
    throw createForbiddenError('Storage key is outside the configured environment prefix');
  }
  const remainder = key.slice(safePrefix.length + 1).split('/');
  if (remainder.includes('branding')) {
    throw createForbiddenError('Permanent branding assets are isolated from order operations');
  }
  const allowedStages: readonly string[] = allowStaging
    ? [...ORDER_ASSET_STAGES, 'staging']
    : ORDER_ASSET_STAGES;
  if (
    remainder.length !== 6 ||
    remainder[0] !== 'shops' ||
    remainder[2] !== 'orders' ||
    !SAFE_SEGMENT.test(remainder[1] ?? '') ||
    !SAFE_SEGMENT.test(remainder[3] ?? '') ||
    !allowedStages.includes(remainder[4] ?? '') ||
    !SAFE_SEGMENT.test(remainder[5] ?? '')
  ) {
    throw createForbiddenError('Invalid order storage object key');
  }
  return key;
}

export function assertOrderDeletionPrefix(prefix: string, orderPrefix: string): string {
  const safePrefix = assertSafeS3Prefix(prefix);
  const parts = orderPrefix.slice(safePrefix.length + 1).split('/');
  if (
    !orderPrefix.startsWith(`${safePrefix}/shops/`) ||
    !orderPrefix.endsWith('/') ||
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
  return orderPrefix;
}

/**
 * Enforces the order's immutable expiry timestamp before any upload, promotion, or stream access.
 */
export function assertAssetAccessAllowed(expiresAt: Date, now: Date = new Date()): void {
  if (Number.isNaN(expiresAt.getTime()) || now.getTime() >= expiresAt.getTime()) {
    throw createForbiddenError('Asset access is locked because the order has expired');
  }
}

export function assertAssetScanClean(scanStatus: AssetScanStatus): void {
  if (!ASSET_SCAN_STATUSES.includes(scanStatus) || scanStatus !== 'CLEAN') {
    throw createForbiddenError('Asset cannot be accessed before malware scanning succeeds');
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
