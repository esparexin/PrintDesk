import type {
  AssetScanStatus,
  FileExpiryHours,
  OrderAssetStage,
  OrderEventActor,
  OrderStatus,
  PaginationMeta,
  PublicOrderFileDto,
  StorageCleanupStatus,
  SupportedUploadMimeType,
  TargetV1FileExtension,
  UploadSessionStatus,
} from '@printdesk/contracts';

export interface ExpectedUploadFileInput {
  clientFileId: string;
  uploadId: string;
  assetId: string;
  originalFilename: string;
  extension: TargetV1FileExtension;
  mimeType: SupportedUploadMimeType;
  declaredSizeBytes: number;
  stagingKey: string;
}

export interface UploadSessionRecord {
  id: string;
  shopId: string;
  idempotencyKey: string;
  requestFingerprint: string;
  customerName: string;
  printInstructions: string;
  expiryHours: FileExpiryHours;
  status: UploadSessionStatus;
  expectedFiles: ExpectedUploadFileInput[];
  orderId: string | null;
  commitIdempotencyKey: string | null;
  recoveryTokenCiphertext: string | null;
  expiresAt: Date;
  completedAt: Date | null;
  createdAt: Date;
}

export interface OrderRecord {
  id: string;
  shopId: string;
  orderNumber: string;
  customerName: string;
  printInstructions: string;
  status: OrderStatus;
  retentionHours: FileExpiryHours;
  uploadCompletedAt: Date;
  expiresAt: Date;
  storageCleanupStatus: StorageCleanupStatus;
  createdAt: Date;
}

export interface OrderFileCoreFields {
  assetId: string;
  uploadId: string;
  originalFilename: string;
  extension: TargetV1FileExtension;
  mimeType: SupportedUploadMimeType;
  sizeBytes: number;
  stage: OrderAssetStage | null;
  storageKey: string | null;
  stagingKey: string | null;
  eTag: string | null;
  versionId: string | null;
  scanStatus: AssetScanStatus;
  scanAttempts?: number;
  scanClaimToken?: string | null;
  scanLeaseUntil?: Date | null;
  nextScanRetryAt?: Date | null;
  failureReason: string | null;
  createdAt: Date;
}

export interface OrderFileRecord extends OrderFileCoreFields {
  id: string;
  shopId: string;
  orderId: string;
}

export interface PublicTrackedOrderRecord {
  shopId: string;
  orderNumber: string;
  status: OrderStatus;
  filesCount: number;
  files: PublicOrderFileDto[];
  submittedAt: Date;
  expiresAt: Date;
}

export interface OrderEventRecord {
  id: string;
  shopId: string;
  orderId: string;
  actorType: OrderEventActor;
  actorUserId: string | null;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  createdAt: Date;
}

export interface CreateOrderWithFilesInput {
  shopId: string;
  uploadSessionId?: string | null;
  orderNumber: string;
  customerName: string;
  printInstructions: string;
  trackingTokenHash: string;
  retentionHours: FileExpiryHours;
  uploadCompletedAt: Date;
  expiresAt: Date;
  files: Array<{
    assetId: string;
    uploadId: string;
    originalFilename: string;
    extension: TargetV1FileExtension;
    mimeType: SupportedUploadMimeType;
    sizeBytes: number;
    stagingKey: string;
    eTag: string | null;
    versionId: string | null;
  }>;
}

export interface OrderListResult {
  items: Array<OrderRecord & { filesCount: number }>;
  pagination: PaginationMeta;
}

export interface UploadSessionRepository {
  createOrReuseUploadSession(input: {
    shopId: string;
    idempotencyKey: string;
    requestFingerprint: string;
    customerName: string;
    printInstructions: string;
    expiryHours: FileExpiryHours;
    expectedFiles: ExpectedUploadFileInput[];
    expiresAt: Date;
    now?: Date;
  }): Promise<{ session: UploadSessionRecord; reused: boolean }>;
  findUploadSessionById(shopId: string, sessionId: string): Promise<UploadSessionRecord | null>;
  completeUploadSessionAtomically(
    shopId: string,
    sessionId: string,
    orderId: string,
    now: Date,
  ): Promise<UploadSessionRecord | null>;
  beginUploadSessionCommit(
    shopId: string,
    sessionId: string,
    commitIdempotencyKey: string,
    now: Date,
    recoveryTokenCiphertext?: string,
  ): Promise<UploadSessionRecord | null>;
  rollbackUploadSessionCommit(shopId: string, sessionId: string): Promise<void>;
  finalizeUploadSessionCommit(
    shopId: string,
    sessionId: string,
    orderId: string,
    recoveryTokenCiphertext: string,
    now: Date,
  ): Promise<UploadSessionRecord | null>;
  countActiveUploadSessionsForShop(shopId: string, now: Date): Promise<number>;
  listExpiredOpenUploadSessions(now: Date, limit: number): Promise<UploadSessionRecord[]>;
  markUploadSessionStatus(sessionId: string, status: UploadSessionStatus): Promise<void>;
}

export interface OrderRepository {
  allocateOrderNumber(shopId: string): Promise<string>;
  createOrderWithFiles(
    input: CreateOrderWithFilesInput,
  ): Promise<{ order: OrderRecord; files: OrderFileRecord[] }>;
  findOrderByTrackingTokenHash(trackingTokenHash: string): Promise<PublicTrackedOrderRecord | null>;
  findOrderByUploadSessionId(
    shopId: string,
    uploadSessionId: string,
  ): Promise<{ order: OrderRecord; files: OrderFileRecord[] } | null>;
  findOrderByIdScoped(
    shopId: string,
    orderId: string,
  ): Promise<{ order: OrderRecord; files: OrderFileRecord[] } | null>;
  findOrderFileScoped(
    shopId: string,
    orderId: string,
    fileId: string,
  ): Promise<OrderFileRecord | null>;
  listOrdersByShop(
    shopId: string,
    query: { page: number; limit: number; q?: string; status?: OrderStatus },
  ): Promise<OrderListResult>;
  transitionOrderStatusScoped(input: {
    shopId: string;
    orderId: string;
    toStatus: OrderStatus;
    allowedFromStatuses?: readonly OrderStatus[];
    actorType: OrderEventActor;
    actorUserId?: string | null;
  }): Promise<OrderRecord | null>;
  listUpdatedOrdersSince(
    shopId: string,
    since: Date,
    limit: number,
  ): Promise<Array<OrderRecord & { filesCount: number }>>;
  listUpdatedOrderFilesSince(
    shopId: string,
    since: Date,
    limit: number,
  ): Promise<OrderFileRecord[]>;
  listOrderEventsScoped(shopId: string, orderId: string): Promise<OrderEventRecord[]>;
  listPendingScanFiles(limit: number): Promise<OrderFileRecord[]>;
  claimPendingScanFileAtomically(input: {
    now: Date;
    leaseUntil: Date;
    claimToken: string;
  }): Promise<OrderFileRecord | null>;
  recordFileScanRetry(input: {
    fileId: string;
    shopId: string;
    claimToken: string;
    nextRetryAt: Date;
    maxAttempts: number;
    failureReason: string;
  }): Promise<'RETRY_SCHEDULED' | 'EXHAUSTED' | 'CLAIM_LOST'>;
  updateFileScanOutcome(input: {
    fileId: string;
    shopId: string;
    scanStatus: AssetScanStatus;
    stage?: OrderAssetStage | null;
    storageKey?: string | null;
    stagingKey?: string | null;
    failureReason?: string | null;
    expectedClaimToken?: string;
  }): Promise<OrderFileRecord | null>;
}
