import { v2 as cloudinary } from 'cloudinary';
import type { CloudinaryEnv } from './env.js';
import {
  createForbiddenError,
  createServiceUnavailableError,
  createValidationError,
} from './errors.js';

export type OrderAssetStage = 'originals' | 'previews' | 'additional' | 'outputs';
export type CloudinaryResourceType = 'image' | 'raw';

const SAFE_SEGMENT = /^[a-zA-Z0-9_-]{1,64}$/;
const SAFE_FOLDER_PATH = /^[a-zA-Z0-9_-]{1,64}(?:\/[a-zA-Z0-9_-]{1,64})*$/;

function assertSegment(value: string, label: string): string {
  if (!SAFE_SEGMENT.test(value)) {
    throw createValidationError(`Invalid ${label} identifier`);
  }
  return value;
}

function assertFolderPath(value: string): string {
  const trimmed = value.trim();
  if (!SAFE_FOLDER_PATH.test(trimmed)) {
    throw createValidationError('Invalid Cloudinary root folder');
  }
  return trimmed;
}

export function buildShopBrandingPrefix(rootFolder: string, shopId: string): string {
  return `${assertFolderPath(rootFolder)}/shops/${assertSegment(shopId, 'shopId')}/branding`;
}

export function buildOrderAssetFolder(
  rootFolder: string,
  shopId: string,
  orderId: string,
  stage: OrderAssetStage,
): string {
  return `${assertFolderPath(rootFolder)}/shops/${assertSegment(shopId, 'shopId')}/orders/${assertSegment(orderId, 'orderId')}/${stage}`;
}

export function buildOrderAssetPublicId(
  rootFolder: string,
  shopId: string,
  orderId: string,
  stage: OrderAssetStage,
  assetId: string,
): string {
  return `${buildOrderAssetFolder(rootFolder, shopId, orderId, stage)}/${assertSegment(assetId, 'assetId')}`;
}

/**
 * Enforces the order's immutable expiry timestamp before any storage access.
 */
export function assertAssetAccessAllowed(expiresAt: Date, now: Date = new Date()): void {
  if (Number.isNaN(expiresAt.getTime()) || now.getTime() >= expiresAt.getTime()) {
    throw createForbiddenError('Asset access is locked because the order has expired');
  }
}

/**
 * Sanitizes a filename for Cloudinary context metadata transport only.
 * Not authoritative: exact original filenames must be persisted in future order metadata.
 */
function sanitizeMetadataFilename(filename: string): string {
  const cleaned = filename
    .trim()
    .replace(/[|=]/g, '_')
    .replace(/[\r\n]/g, '')
    .slice(0, 180);
  if (cleaned.length === 0) {
    throw createValidationError('Original filename must not be empty');
  }
  return cleaned;
}

export interface SignedUploadInput {
  shopId: string;
  orderId: string;
  stage: OrderAssetStage;
  assetId: string;
  originalFilename: string;
  resourceType: CloudinaryResourceType;
  timestampSec?: number;
}

export interface SignedUploadParams {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  publicId: string;
  type: 'authenticated';
  resourceType: CloudinaryResourceType;
  context: string;
}

export interface AuthenticatedStreamInput {
  publicId: string;
  resourceType: CloudinaryResourceType;
  format: string;
  expiresAt: Date;
  now?: Date;
  fetchImpl?: typeof fetch;
}

export interface AuthenticatedAssetStream {
  body: ReadableStream<Uint8Array>;
  contentType: string;
  contentLength: string | null;
}

export function createCloudinaryAdapter(env: CloudinaryEnv) {
  const rootFolder = assertFolderPath(env.folder);
  cloudinary.config({
    cloud_name: env.cloudName,
    api_key: env.apiKey,
    api_secret: env.apiSecret,
    secure: true,
  });

  function prepareSignedUploadParams(input: SignedUploadInput): SignedUploadParams {
    const timestamp = input.timestampSec ?? Math.floor(Date.now() / 1000);
    const publicId = buildOrderAssetPublicId(
      rootFolder,
      input.shopId,
      input.orderId,
      input.stage,
      input.assetId,
    );
    const context = `original_filename=${sanitizeMetadataFilename(input.originalFilename)}`;

    const paramsToSign = {
      context,
      public_id: publicId,
      timestamp,
      type: 'authenticated',
    };
    const signature = cloudinary.utils.api_sign_request(paramsToSign, env.apiSecret);

    return {
      cloudName: env.cloudName,
      apiKey: env.apiKey,
      timestamp,
      signature,
      publicId,
      type: 'authenticated',
      resourceType: input.resourceType,
      context,
    };
  }

  async function fetchAuthenticatedAssetStream(
    input: AuthenticatedStreamInput,
  ): Promise<AuthenticatedAssetStream> {
    const now = input.now ?? new Date();
    assertAssetAccessAllowed(input.expiresAt, now);

    const nowSec = Math.floor(now.getTime() / 1000);
    const orderExpSec = Math.floor(input.expiresAt.getTime() / 1000);
    if (orderExpSec <= nowSec) {
      throw createForbiddenError('Asset access is locked because the order has expired');
    }
    const shortExpSec = Math.min(nowSec + 60, orderExpSec);

    const internalUrl = cloudinary.utils.private_download_url(input.publicId, input.format, {
      resource_type: input.resourceType,
      type: 'authenticated',
      expires_at: shortExpSec,
    });

    const doFetch = input.fetchImpl ?? fetch;
    let response: Response;
    try {
      response = await doFetch(internalUrl, {
        method: 'GET',
        signal: AbortSignal.timeout(15000),
      });
    } catch (error) {
      throw createServiceUnavailableError(
        'Cloudinary asset retrieval failed',
        'Storage service temporarily unavailable',
        error,
      );
    }

    if (!response.ok || !response.body) {
      throw createServiceUnavailableError(
        `Cloudinary asset retrieval returned HTTP ${response.status}`,
        'Storage service temporarily unavailable',
      );
    }

    return {
      body: response.body,
      contentType: response.headers.get('content-type') ?? 'application/octet-stream',
      contentLength: response.headers.get('content-length'),
    };
  }

  async function deleteAuthenticatedAsset(
    publicId: string,
    resourceType: CloudinaryResourceType,
  ): Promise<{ result: string }> {
    try {
      const response = (await cloudinary.uploader.destroy(publicId, {
        resource_type: resourceType,
        type: 'authenticated',
        invalidate: true,
      })) as { result?: string };
      return { result: response.result ?? 'unknown' };
    } catch (error) {
      throw createServiceUnavailableError(
        'Cloudinary asset deletion failed',
        'Storage service temporarily unavailable',
        error,
      );
    }
  }

  return {
    rootFolder,
    prepareSignedUploadParams,
    fetchAuthenticatedAssetStream,
    deleteAuthenticatedAsset,
  };
}
