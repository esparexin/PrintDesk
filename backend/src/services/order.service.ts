import {
  CreateOrderSchema,
  FILE_UPLOAD_POLICY,
  InitUploadSessionSchema,
  ShopSlugSchema,
  type CreateOrderResponse,
  type InitUploadSessionResponse,
  type OperatorOrderSseEvent,
  type PublicOrderTrackingDto,
} from '@printdesk/contracts';
import {
  buildOrderRootPrefix,
  createConflictError,
  createNotFoundError,
  createRateLimitedError,
  createServiceUnavailableError,
  hashOpaqueToken,
  parseWithSchema,
  type MongoOrderPersistence,
  type OrderFileRecord,
  type OrderStorageAdapter,
} from '@printdesk/server-core';
import type { ShopRepositories } from '../repositories/interfaces.js';
import {
  buildOrderTrackingPath,
  createOrLoadCommittedOrder,
  prepareCommitTrackingSecret,
  toPublicOrderTrackingDto,
  tryRecoverCompletedOrderResponse,
} from './orderCommit.js';
import { assertOrderFileReadyAndUnexpired } from './orderVerification.js';
import {
  buildCandidateUploadFiles,
  buildUploadSessionFingerprint,
  issuePresignedUploadGrants,
} from './uploadGrants.js';
import { toOperatorOrderSummaryDto } from './operatorOrder.service.js';

export interface OrderServiceDeps {
  shopRepos: Pick<ShopRepositories, 'findShopBySlug' | 'findShopById'>;
  orderPersistence: Pick<MongoOrderPersistence, 'uploads' | 'orders' | 'cleanup'>;
  storage: OrderStorageAdapter | null;
  uploadsEnabled: boolean;
  externalMalwareScanEnabled?: boolean;
  trackingTokenSecret: string;
  maxActiveSessionsPerShop?: number;
  onOrderEvent?: (event: OperatorOrderSseEvent) => void;
  now?: () => Date;
}

export interface OrderService {
  initCustomerUpload(shopSlug: string, rawInput: unknown): Promise<InitUploadSessionResponse>;
  createCustomerOrder(shopSlug: string, rawInput: unknown): Promise<CreateOrderResponse>;
  trackCustomerOrder(rawToken: string): Promise<PublicOrderTrackingDto>;
  assertOrderFileAccessibleForOperator(
    shopId: string,
    orderId: string,
    fileId: string,
  ): Promise<OrderFileRecord>;
}

const DEFAULT_MAX_ACTIVE_SESSIONS_PER_SHOP = 100;

/**
 * Creates customer upload initialization, order creation, and private tracking services.
 */
export function createOrderService(deps: OrderServiceDeps): OrderService {
  const getNow = deps.now ?? (() => new Date());
  const maxActiveSessions = deps.maxActiveSessionsPerShop ?? DEFAULT_MAX_ACTIVE_SESSIONS_PER_SHOP;

  function requireUploadsReady(): OrderStorageAdapter {
    if (!deps.uploadsEnabled || !deps.storage) {
      throw createServiceUnavailableError(
        'Customer uploads are disabled by server configuration',
        'Customer uploads are currently unavailable. Please contact the print shop.',
      );
    }
    return deps.storage;
  }

  async function requireActiveShopBySlug(rawSlug: string) {
    const slug = parseWithSchema(ShopSlugSchema, rawSlug);
    const shop = await deps.shopRepos.findShopBySlug(slug);
    if (!shop || !shop.isActive) {
      throw createNotFoundError('Print shop not found');
    }
    return shop;
  }

  return {
    async initCustomerUpload(rawShopSlug, rawInput): Promise<InitUploadSessionResponse> {
      const storage = requireUploadsReady();
      const shop = await requireActiveShopBySlug(rawShopSlug);
      const parsed = parseWithSchema(InitUploadSessionSchema, rawInput);
      const now = getNow();

      const activeSessions = await deps.orderPersistence.uploads.countActiveUploadSessionsForShop(
        shop.id,
        now,
      );
      if (activeSessions >= maxActiveSessions) {
        throw createRateLimitedError('Shop upload session quota exceeded');
      }

      const candidateFiles = buildCandidateUploadFiles(storage.rootPrefix, shop.id, parsed.files);
      const sessionExpiresAt = new Date(
        now.getTime() + FILE_UPLOAD_POLICY.uploadSessionTtlMinutes * 60 * 1000,
      );
      const { session } = await deps.orderPersistence.uploads.createOrReuseUploadSession({
        shopId: shop.id,
        idempotencyKey: parsed.idempotencyKey,
        requestFingerprint: buildUploadSessionFingerprint(shop.id, parsed),
        customerName: parsed.customerName,
        printInstructions: parsed.printInstructions,
        expiryHours: parsed.expiryHours,
        expectedFiles: candidateFiles,
        expiresAt: sessionExpiresAt,
        now,
      });

      if (session.status !== 'INITIATED' || session.expiresAt <= now) {
        throw createConflictError('Upload session is expired or already submitted');
      }

      const grants = await issuePresignedUploadGrants(storage, shop.id, session, now);
      return { uploadSessionId: session.id, expiresAt: session.expiresAt.toISOString(), grants };
    },

    async createCustomerOrder(rawShopSlug, rawInput): Promise<CreateOrderResponse> {
      const storage = requireUploadsReady();
      const shop = await requireActiveShopBySlug(rawShopSlug);
      const parsed = parseWithSchema(CreateOrderSchema, rawInput);
      const now = getNow();

      const existingSession = await deps.orderPersistence.uploads.findUploadSessionById(
        shop.id,
        parsed.uploadSessionId,
      );
      if (!existingSession) {
        throw createNotFoundError('Upload session not found');
      }

      const existingOrder = await deps.orderPersistence.orders.findOrderByUploadSessionId(
        shop.id,
        existingSession.id,
      );
      const recovered = tryRecoverCompletedOrderResponse(
        existingSession,
        parsed.idempotencyKey,
        deps.trackingTokenSecret,
        existingOrder,
      );
      if (recovered) return recovered;

      const secret = prepareCommitTrackingSecret(existingSession, deps.trackingTokenSecret);
      const lockedSession = await deps.orderPersistence.uploads.beginUploadSessionCommit(
        shop.id,
        parsed.uploadSessionId,
        parsed.idempotencyKey,
        now,
        secret.alreadyStoredCipher ? undefined : secret.cipherText,
      );
      if (!lockedSession) {
        throw createConflictError(
          'Upload session is unavailable, expired, or currently processing',
        );
      }

      try {
        const createdOrder = await createOrLoadCommittedOrder(
          deps.orderPersistence.orders,
          storage,
          lockedSession,
          secret.trackingTokenHash,
          now,
          Boolean(deps.externalMalwareScanEnabled),
        );
        await deps.orderPersistence.cleanup.enqueueCleanupJobIdempotent({
          shopId: shop.id,
          orderId: createdOrder.order.id,
          orderPrefix: buildOrderRootPrefix(storage.rootPrefix, shop.id, createdOrder.order.id),
          runAt: createdOrder.order.expiresAt,
        });
        await deps.orderPersistence.uploads.finalizeUploadSessionCommit(
          shop.id,
          lockedSession.id,
          createdOrder.order.id,
          secret.cipherText,
          now,
        );

        deps.onOrderEvent?.({
          type: 'order.created',
          shopId: shop.id,
          order: toOperatorOrderSummaryDto(createdOrder.order, createdOrder.files.length),
        });

        return {
          orderNumber: createdOrder.order.orderNumber,
          status: createdOrder.order.status,
          trackingToken: secret.trackingToken,
          trackingPath: buildOrderTrackingPath(secret.trackingToken),
          expiresAt: createdOrder.order.expiresAt.toISOString(),
          filesCount: createdOrder.files.length,
        };
      } catch (error) {
        await deps.orderPersistence.uploads.rollbackUploadSessionCommit(shop.id, lockedSession.id);
        throw error;
      }
    },

    async trackCustomerOrder(rawToken): Promise<PublicOrderTrackingDto> {
      const token = rawToken.trim();
      if (token.length < 32) {
        throw createNotFoundError('Order tracking link not found');
      }
      const tracked = await deps.orderPersistence.orders.findOrderByTrackingTokenHash(
        hashOpaqueToken(token),
      );
      if (!tracked) {
        throw createNotFoundError('Order tracking link not found');
      }
      const shop = await deps.shopRepos.findShopById(tracked.shopId);
      if (!shop || !shop.isActive) {
        throw createNotFoundError('Order tracking link not found');
      }
      return toPublicOrderTrackingDto(shop.name, shop.slug, tracked);
    },

    async assertOrderFileAccessibleForOperator(shopId, orderId, fileId): Promise<OrderFileRecord> {
      return assertOrderFileReadyAndUnexpired(
        deps.orderPersistence.orders,
        shopId,
        orderId,
        fileId,
        getNow(),
      );
    },
  };
}
