import type { GetObjectCommandOutput, S3Client } from '@aws-sdk/client-s3';
import type { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { AssetScanStatus, OrderAssetStage } from '@printdesk/contracts';

export interface PresignedUploadInput {
  shopId: string;
  orderId: string;
  uploadId: string;
  contentType: string;
  contentLengthBytes: number;
  expiresAt: Date;
  ttlSeconds?: number;
  maxSizeBytes?: number;
  now?: Date;
}

export interface PresignedUploadGrant {
  uploadUrl: string;
  key: string;
  expiresInSeconds: number;
  requiredHeaders: Record<string, string>;
}

export interface PromoteUploadInput {
  shopId: string;
  orderId: string;
  uploadId: string;
  assetId: string;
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

export interface S3AdapterOptions {
  client?: S3Client;
  signUrl?: typeof getSignedUrl;
}
