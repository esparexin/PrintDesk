import type { GetObjectCommandOutput, S3Client } from '@aws-sdk/client-s3';
import type { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { AssetScanStatus, OrderAssetStage } from '@printdesk/contracts';

export interface PresignedUploadInput {
  shopId: string;
  orderId: string;
  uploadId: string;
  contentType: string;
  contentLengthBytes: number;
  orderExpiresAt?: Date;
  ttlSeconds?: number;
  maxSizeBytes?: number;
  now?: Date;
}

export interface PresignedUploadGrant {
  uploadUrl: string;
  key: string;
  expiresInSeconds: number;
  uploadExpiresAt: Date;
  requiredHeaders: Record<string, string>;
}

export interface PromoteUploadInput {
  shopId: string;
  orderId: string;
  uploadId: string;
  assetId: string;
  stagingKey?: string;
  expectedETag: string;
  expectedVersionId?: string;
  stage?: Extract<OrderAssetStage, 'originals'>;
  scanStatus: AssetScanStatus;
  expiresAt: Date;
  now?: Date;
}

export interface AuthenticatedS3StreamInput {
  key: string;
  expiresAt: Date;
  scanStatus: AssetScanStatus;
  range?: string;
  now?: Date;
}

export interface S3AssetStreamResult {
  body: NonNullable<GetObjectCommandOutput['Body']>;
  statusCode: 200 | 206;
  contentType: string;
  contentLength: number | null;
  contentRange: string | null;
  acceptRanges: string | null;
}

export interface HeadOrderAssetResult {
  exists: boolean;
  size: number | null;
  eTag: string | null;
  versionId: string | null;
}

export interface DeleteOrderAssetResult {
  deletedCount: number;
  verifiedEmpty: boolean;
}

export interface ReadStagingRangeInput {
  key: string;
  start: number;
  end: number;
  expectedETag?: string | null | undefined;
  expectedVersionId?: string | null | undefined;
}

export interface S3AdapterOptions {
  client?: S3Client;
  signUrl?: typeof getSignedUrl;
}
