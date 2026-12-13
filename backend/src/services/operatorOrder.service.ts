import {
  ALLOWED_ORDER_STATUS_TRANSITIONS,
  OperatorOrderListQuerySchema,
  UpdateOrderStatusSchema,
  type OperatorOrderDetailDto,
  type OperatorOrderFileDto,
  type OperatorOrderListResponse,
  type OperatorOrderSseEvent,
  type OperatorOrderSummaryDto,
  type UserRole,
} from '@printdesk/contracts';
import {
  createConflictError,
  createForbiddenError,
  createNotFoundError,
  createServiceUnavailableError,
  parseWithSchema,
  type MongoOrderPersistence,
  type OrderFileRecord,
  type OrderRecord,
  type OrderStorageAdapter,
  type S3AssetStreamResult,
} from '@printdesk/server-core';
import type { AuthRepositories, ShopRepositories } from '../repositories/interfaces.js';
import {
  executeAuthorizedOrderFileDownload,
  type OrderFileDownloadStreamResult,
} from './orderDownload.js';
import { assertOrderFileReadyAndUnexpired } from './orderVerification.js';

export function toOperatorOrderSummaryDto(
  order: OrderRecord,
  filesCount: number,
): OperatorOrderSummaryDto {
  return {
    id: order.id,
    shopId: order.shopId,
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    status: order.status,
    downloadAuthorized: order.downloadAuthorized,
    downloadConsentUpdatedAt: order.downloadConsentUpdatedAt
      ? order.downloadConsentUpdatedAt.toISOString()
      : null,
    filesCount,
    storageCleanupStatus: order.storageCleanupStatus,
    uploadCompletedAt: order.uploadCompletedAt.toISOString(),
    expiresAt: order.expiresAt.toISOString(),
    createdAt: order.createdAt.toISOString(),
  };
}

export function toOperatorOrderFileDto(file: OrderFileRecord): OperatorOrderFileDto {
  return {
    id: file.id,
    assetId: file.assetId,
    originalFilename: file.originalFilename,
    extension: file.extension,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
    stage: file.stage,
    scanStatus: file.scanStatus,
    failureReason: file.failureReason,
  };
}

export interface OperatorOrderServiceDeps {
  orders: MongoOrderPersistence['orders'];
  storage: OrderStorageAdapter | null;
  authRepos?: Pick<AuthRepositories, 'findUserById' | 'recordAudit'>;
  shopRepos?: Pick<ShopRepositories, 'findShopById' | 'findMembership'>;
  onOrderEvent?: (event: OperatorOrderSseEvent) => void;
  now?: () => Date;
}

export interface OperatorOrderFileStreamResult {
  file: OrderFileRecord;
  stream: S3AssetStreamResult;
}

export type OperatorOrderFileDownloadResult = OrderFileDownloadStreamResult;

export interface OperatorOrderService {
  listShopOrders(shopId: string, rawQuery: unknown): Promise<OperatorOrderListResponse>;
  getShopOrderDetail(shopId: string, orderId: string): Promise<OperatorOrderDetailDto>;
  updateShopOrderStatus(
    shopId: string,
    orderId: string,
    actorUserId: string,
    rawInput: unknown,
  ): Promise<OperatorOrderSummaryDto>;
  openShopOrderFileStream(
    shopId: string,
    orderId: string,
    fileId: string,
    rangeHeader?: string,
  ): Promise<OperatorOrderFileStreamResult>;
  openShopOrderFileDownload(input: {
    shopId: string;
    orderId: string;
    fileId: string;
    actorUserId: string;
    fallbackRole?: UserRole;
  }): Promise<OperatorOrderFileDownloadResult>;
  recordDownloadStreamOutcome(input: {
    shopId: string;
    orderId: string;
    fileId: string;
    actorUserId: string;
    actorRole: UserRole | null;
    completed: boolean;
  }): Promise<void>;
}

/**
 * Creates shop-scoped operator dashboard services for queue listing, status transitions, and streaming.
 */
export function createOperatorOrderService(deps: OperatorOrderServiceDeps): OperatorOrderService {
  const getNow = deps.now ?? (() => new Date());

  return {
    async listShopOrders(shopId, rawQuery): Promise<OperatorOrderListResponse> {
      const parsed = parseWithSchema(OperatorOrderListQuerySchema, rawQuery);
      const result = await deps.orders.listOrdersByShop(shopId, {
        page: parsed.page,
        limit: parsed.limit,
        ...(parsed.q ? { q: parsed.q } : {}),
        ...(parsed.status ? { status: parsed.status } : {}),
      });
      return {
        items: result.items.map((item) => toOperatorOrderSummaryDto(item, item.filesCount)),
        pagination: result.pagination,
      };
    },

    async getShopOrderDetail(shopId, orderId): Promise<OperatorOrderDetailDto> {
      const found = await deps.orders.findOrderByIdScoped(shopId, orderId);
      if (!found) {
        throw createNotFoundError('Print request not found');
      }
      return {
        ...toOperatorOrderSummaryDto(found.order, found.files.length),
        printInstructions: found.order.printInstructions,
        files: found.files.map(toOperatorOrderFileDto),
      };
    },

    async updateShopOrderStatus(
      shopId,
      orderId,
      actorUserId,
      rawInput,
    ): Promise<OperatorOrderSummaryDto> {
      const parsed = parseWithSchema(UpdateOrderStatusSchema, rawInput);
      const current = await deps.orders.findOrderByIdScoped(shopId, orderId);
      if (!current) {
        throw createNotFoundError('Print request not found');
      }
      if (!ALLOWED_ORDER_STATUS_TRANSITIONS[current.order.status].includes(parsed.status)) {
        throw createConflictError(
          `Cannot move order from ${current.order.status} to ${parsed.status}`,
        );
      }

      const updated = await deps.orders.transitionOrderStatusScoped({
        shopId,
        orderId,
        toStatus: parsed.status,
        allowedFromStatuses: [current.order.status],
        actorType: 'OPERATOR',
        actorUserId,
      });
      if (!updated) {
        throw createConflictError('Order status was updated by another operator. Please refresh.');
      }

      const summary = toOperatorOrderSummaryDto(updated, current.files.length);
      deps.onOrderEvent?.({ type: 'order.updated', shopId, order: summary });
      return summary;
    },

    async openShopOrderFileStream(
      shopId,
      orderId,
      fileId,
      rangeHeader,
    ): Promise<OperatorOrderFileStreamResult> {
      const now = getNow();
      const foundOrder = await deps.orders.findOrderByIdScoped(shopId, orderId);
      if (!foundOrder) {
        throw createNotFoundError('Print request not found');
      }
      const file = await assertOrderFileReadyAndUnexpired(
        deps.orders,
        shopId,
        orderId,
        fileId,
        now,
      );
      if (!file.storageKey) {
        throw createForbiddenError('File is still being finalized for secure access');
      }
      if (!deps.storage) {
        throw createServiceUnavailableError('File storage is currently unavailable');
      }
      const stream = await deps.storage.openAuthenticatedAssetStream({
        key: file.storageKey,
        scanStatus: file.scanStatus,
        expiresAt: foundOrder.order.expiresAt,
        ...(rangeHeader ? { range: rangeHeader } : {}),
        now,
      });
      return { file, stream };
    },

    async openShopOrderFileDownload(input): Promise<OperatorOrderFileDownloadResult> {
      return executeAuthorizedOrderFileDownload({
        shopId: input.shopId,
        orderId: input.orderId,
        fileId: input.fileId,
        actorUserId: input.actorUserId,
        ...(input.fallbackRole ? { fallbackRole: input.fallbackRole } : {}),
        orders: deps.orders,
        storage: deps.storage,
        ...(deps.authRepos ? { authRepos: deps.authRepos } : {}),
        ...(deps.shopRepos ? { shopRepos: deps.shopRepos } : {}),
        now: getNow(),
      });
    },

    async recordDownloadStreamOutcome(input): Promise<void> {
      await deps.authRepos?.recordAudit({
        shopId: input.shopId,
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        orderId: input.orderId,
        fileId: input.fileId,
        action: input.completed
          ? 'ORDER_FILE_DOWNLOAD_STREAM_COMPLETED'
          : 'ORDER_FILE_DOWNLOAD_STREAM_FAILED',
        targetType: 'ORDER_FILE',
        targetId: input.fileId,
      });
    },
  };
}
