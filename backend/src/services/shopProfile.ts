import { randomBytes } from 'node:crypto';
import {
  CommitShopLogoSchema,
  extractShopLogoExtension,
  InitShopLogoUploadSchema,
  isAllowedShopLogoMimeType,
  isExtensionMatchingMimeType,
  SHOP_LOGO_POLICY,
  ShopSlugSchema,
  UpdateShopProfileSchema,
  type InitShopLogoUploadResponse,
  type ShopLogoExtension,
} from '@printdesk/contracts';
import {
  assertShopBrandingKey,
  createConflictError,
  createNotFoundError,
  createServiceUnavailableError,
  createValidationError,
  parseWithSchema,
  type OrderStorageAdapter,
  type S3AssetStreamResult,
} from '@printdesk/server-core';
import type { ShopRecord, ShopRepositories } from '../repositories/interfaces.js';
import { verifyUploadedFileStructure } from './fileStructure.js';
import { requireShopCapability } from './shopAuthz.js';

const PROFILE_KEYS = [
  'businessOwnerName',
  'contactPhone',
  'businessEmail',
  'whatsappNumber',
] as const;

const ADDRESS_KEYS = [
  'addressLine1',
  'addressLine2',
  'city',
  'district',
  'state',
  'pinCode',
] as const;

function buildProfileUpdateOps(rawInput: unknown) {
  const patch = parseWithSchema(UpdateShopProfileSchema, rawInput);
  const setFields: Record<string, unknown> = {};
  const unsetFields: string[] = [];

  if (patch.name !== undefined) setFields['name'] = patch.name;
  for (const key of PROFILE_KEYS) {
    const val = patch[key];
    if (val === undefined) continue;
    if (val === '') unsetFields.push(key);
    else setFields[key] = val;
  }
  if (patch.address) {
    for (const key of ADDRESS_KEYS) {
      const val = patch.address[key];
      if (val === undefined) continue;
      if (val === '') unsetFields.push(`address.${key}`);
      else setFields[`address.${key}`] = val;
    }
  }
  return { setFields, unsetFields };
}

function assertLogoExtAndMime(filename: string, mimeType: string): ShopLogoExtension {
  const ext = extractShopLogoExtension(filename);
  if (!ext || !isAllowedShopLogoMimeType(mimeType) || !isExtensionMatchingMimeType(ext, mimeType)) {
    throw createValidationError(
      'Shop logo must be a valid PNG, JPEG, or WebP image matching its extension',
    );
  }
  return ext;
}

function requireActiveEditableShop(shop: ShopRecord | null): ShopRecord {
  if (!shop) throw createNotFoundError('Shop not found');
  if (shop.archivedAt) {
    throw createConflictError('Restore the archived shop before modifying profile or logo');
  }
  return shop;
}

export type ShopAuditFn = (
  shopId: string,
  actorUserId: string,
  action: string,
  targetType: string,
  targetId: string,
) => Promise<void>;

export async function executeUpdateShopProfile(
  shopRepos: ShopRepositories,
  audit: ShopAuditFn,
  shopId: string,
  actorUserId: string,
  rawInput: unknown,
): Promise<ShopRecord> {
  await requireShopCapability(shopRepos, shopId, actorUserId, 'canManageShopProfile');
  requireActiveEditableShop(await shopRepos.findShopById(shopId));
  const ops = buildProfileUpdateOps(rawInput);
  const updated = await shopRepos.updateShopProfileById(shopId, ops);
  if (!updated) throw createNotFoundError('Shop not found');
  await audit(shopId, actorUserId, 'SHOP_PROFILE_UPDATED', 'SHOP', shopId);
  return updated;
}

export async function executeInitShopLogoUpload(
  shopRepos: ShopRepositories,
  storage: OrderStorageAdapter | null | undefined,
  shopId: string,
  actorUserId: string,
  rawInput: unknown,
  now: Date,
): Promise<InitShopLogoUploadResponse> {
  await requireShopCapability(shopRepos, shopId, actorUserId, 'canManageShopProfile');
  requireActiveEditableShop(await shopRepos.findShopById(shopId));
  if (!storage) {
    throw createServiceUnavailableError('Shop logo storage is unavailable');
  }
  const input = parseWithSchema(InitShopLogoUploadSchema, rawInput);
  assertLogoExtAndMime(input.originalFilename, input.mimeType);
  const stagingId = `logo_stg_${randomBytes(12).toString('hex')}`;
  const grant = await storage.createBrandingPresignedUpload({
    shopId,
    stagingId,
    contentType: input.mimeType,
    contentLengthBytes: input.sizeBytes,
    now,
  });
  return {
    stagingId,
    stagingKey: grant.key,
    uploadUrl: grant.uploadUrl,
    expiresInSeconds: grant.expiresInSeconds,
    requiredHeaders: grant.requiredHeaders,
  };
}

export async function executeCommitShopLogo(
  shopRepos: ShopRepositories,
  storage: OrderStorageAdapter | null | undefined,
  audit: ShopAuditFn,
  shopId: string,
  actorUserId: string,
  rawInput: unknown,
  now: Date,
): Promise<void> {
  await requireShopCapability(shopRepos, shopId, actorUserId, 'canManageShopProfile');
  const current = requireActiveEditableShop(await shopRepos.findShopById(shopId));
  if (!storage) throw createServiceUnavailableError('Shop logo storage is unavailable');

  const input = parseWithSchema(CommitShopLogoSchema, rawInput);
  const ext = assertLogoExtAndMime(input.originalFilename, input.mimeType);
  assertShopBrandingKey(storage.rootPrefix, shopId, input.stagingKey, true);

  const head = await storage.headBrandingAsset(shopId, input.stagingKey);
  if (
    !head.exists ||
    head.size === null ||
    head.size < SHOP_LOGO_POLICY.minBytes ||
    head.size > SHOP_LOGO_POLICY.maxFileSizeBytes
  ) {
    throw createValidationError('Uploaded shop logo is missing or exceeds 2 MB limit');
  }
  if (!head.eTag) throw createValidationError('Uploaded shop logo metadata is incomplete');

  const headBytes = await storage.readBrandingStagingRange(shopId, input.stagingKey, 0, 511);
  const tailStart = Math.max(0, head.size - 512);
  const tailBytes = await storage.readBrandingStagingRange(
    shopId,
    input.stagingKey,
    tailStart,
    head.size - 1,
  );
  const structure = verifyUploadedFileStructure({
    headBytes,
    tailBytes,
    totalSizeBytes: head.size,
    extension: ext,
  });
  if (!structure.valid) {
    await storage.deleteBrandingAsset(shopId, input.stagingKey).catch(() => undefined);
    throw createValidationError(structure.reason ?? 'Invalid shop logo image file');
  }

  const previousLogoKey = current.logo?.assetKey;
  const assetId = `logo_${randomBytes(12).toString('hex')}`;
  const promoted = await storage.promoteBrandingLogo({
    shopId,
    stagingId: input.stagingId,
    assetId,
    expectedETag: head.eTag,
    contentType: input.mimeType,
  });
  await shopRepos.updateShopLogoById(shopId, {
    assetKey: promoted.key,
    assetId,
    mimeType: input.mimeType,
    updatedAt: now,
  });
  if (previousLogoKey && previousLogoKey !== promoted.key) {
    await storage.deleteBrandingAsset(shopId, previousLogoKey).catch(() => undefined);
  }
  await audit(shopId, actorUserId, 'SHOP_LOGO_UPDATED', 'SHOP', shopId);
}

export async function executeRemoveShopLogo(
  shopRepos: ShopRepositories,
  storage: OrderStorageAdapter | null | undefined,
  audit: ShopAuditFn,
  shopId: string,
  actorUserId: string,
): Promise<void> {
  await requireShopCapability(shopRepos, shopId, actorUserId, 'canManageShopProfile');
  const current = requireActiveEditableShop(await shopRepos.findShopById(shopId));
  await shopRepos.updateShopLogoById(shopId, null);
  if (current.logo?.assetKey && storage) {
    await storage.deleteBrandingAsset(shopId, current.logo.assetKey).catch(() => undefined);
  }
  await audit(shopId, actorUserId, 'SHOP_LOGO_REMOVED', 'SHOP', shopId);
}

export async function executeOpenPublicLogo(
  shopRepos: ShopRepositories,
  storage: OrderStorageAdapter | null | undefined,
  rawSlug: string,
  requestedVersion?: string,
): Promise<{ stream: S3AssetStreamResult; mimeType: string; versionMatched: boolean }> {
  const parsed = ShopSlugSchema.safeParse(rawSlug);
  if (!parsed.success) throw createNotFoundError('Shop logo not found');
  const shop = await shopRepos.findShopBySlug(parsed.data);
  if (!shop || !shop.logo || !storage) {
    throw createNotFoundError('Shop logo not found');
  }
  const stream = await storage.openBrandingLogoStream(shop.id, shop.logo.assetKey);
  return {
    stream,
    mimeType: shop.logo.mimeType,
    versionMatched: Boolean(requestedVersion && requestedVersion === shop.logo.assetId),
  };
}
