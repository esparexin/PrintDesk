import type { PublicOrderFileDto } from '@printdesk/contracts';
import type { OrderDocument, OrderEventDocument, OrderFileDocument } from './models/index.js';
import type { OrderEventRecord, OrderFileRecord, OrderRecord } from './orderInterfaces.js';

export function mapOrderRecord(doc: OrderDocument): OrderRecord {
  return {
    id: doc._id.toString(),
    shopId: doc.shopId.toString(),
    orderNumber: doc.orderNumber,
    customerName: doc.customerName,
    printInstructions: doc.printInstructions,
    status: doc.status,
    downloadAuthorized: Boolean(doc.downloadAuthorized),
    downloadConsentUpdatedAt: doc.downloadConsentUpdatedAt ?? null,
    retentionHours: doc.retentionHours,
    uploadCompletedAt: doc.uploadCompletedAt,
    expiresAt: doc.expiresAt,
    storageCleanupStatus: doc.storageCleanupStatus,
    createdAt: doc.createdAt,
  };
}

export function mapOrderFile(doc: OrderFileDocument): OrderFileRecord {
  return {
    id: doc._id.toString(),
    assetId: doc.assetId,
    shopId: doc.shopId.toString(),
    orderId: doc.orderId.toString(),
    uploadId: doc.uploadId,
    originalFilename: doc.originalFilename,
    extension: doc.extension,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    stage: doc.stage,
    storageKey: doc.storageKey,
    stagingKey: doc.stagingKey,
    eTag: doc.eTag,
    versionId: doc.versionId,
    scanStatus: doc.scanStatus,
    scanAttempts: doc.scanAttempts ?? 0,
    scanClaimToken: doc.scanClaimToken ?? null,
    scanLeaseUntil: doc.scanLeaseUntil ?? null,
    nextScanRetryAt: doc.nextScanRetryAt ?? null,
    failureReason: doc.failureReason,
    createdAt: doc.createdAt,
  };
}

/**
 * Strips all internal storage, ETag, version, and credential references from customer-facing files.
 */
export function mapPublicOrderFile(doc: OrderFileDocument): PublicOrderFileDto {
  return {
    id: doc._id.toString(),
    originalFilename: doc.originalFilename,
    extension: doc.extension,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    scanStatus: doc.scanStatus,
    failureReason: doc.failureReason,
  };
}

export function mapOrderEvent(doc: OrderEventDocument): OrderEventRecord {
  return {
    id: doc._id.toString(),
    shopId: doc.shopId.toString(),
    orderId: doc.orderId.toString(),
    actorType: doc.actorType,
    actorUserId: doc.actorUserId ? doc.actorUserId.toString() : null,
    fromStatus: doc.fromStatus,
    toStatus: doc.toStatus,
    createdAt: doc.createdAt,
  };
}

export function escapeSearchRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
