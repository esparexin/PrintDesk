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
  parseWithSchema,
  type MongoOrderPersistence,
  type OrderFileRecord,
  type OrderStorageAdapter,
} from '@printdesk/server-core';
import type { AuthRepositories, ShopRepositories } from '../repositories/interfaces.js';
import {
  buildOrderTrackingPath,
  createOrLoadCommittedOrder,
  prepareCommitTrackingSecret,
  tryRecoverCompletedOrderResponse,
} from './orderCommit.js';
import {
  executeCustomerDownloadConsentUpdate,
  executeCustomerOrderFilePurge,
  executeTrackCustomerOrder,
  recordOrderDownloadConsentAudit,
} from './orderTracking.js';
import { assertOrderFileReadyAndUnexpired } from './orderVerification.js';
import {
  buildCandidateUploadFiles,
  buildUploadSessionFingerprint,
  issuePresignedUploadGrants,
} from './uploadGrants.js';
import { toOperatorOrderSummaryDto } from './operatorOrder.service.js';
import { assertShopAcceptingNewOrders, type SubscriptionGateRepo } from './subscriptionGate.js';

export interface OrderServiceDeps {
  shopRepos: Pick<ShopRepositories, 'findShopBySlug' | 'findShopById'> &
    Partial<Pick<ShopRepositories, 'listMembersByShopId'>>;
  subscriptionRepos?: SubscriptionGateRepo;
  authRepos?: Pick<AuthRepositories, 'recordAudit'>;
  orderPersistence: Pick<MongoOrderPersistence, 'uploads' | 'orders' | 'cleanup'> &
    Partial<Pick<MongoOrderPersistence, 'layouts'>>;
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
  updateCustomerDownloadConsent(
    rawToken: string,
    rawInput: unknown,
  ): Promise<PublicOrderTrackingDto>;
  deleteCustomerOrderFiles(rawToken: string): Promise<PublicOrderTrackingDto>;
  assertOrderFileAccessibleForOperator(
    shopId: string,
    orderId: string,
    fileId: string,
  ): Promise<OrderFileRecord>;
}

const DEFAULT_MAX_ACTIVE_SESSIONS_PER_SHOP = 100;

/** Creates customer upload initialization, order creation, and private tracking services. */
export function createOrderService(deps: OrderServiceDeps): OrderService {
  const getNow = deps.now ?? (() => new Date());
  const { uploads, orders, cleanup, layouts } = deps.orderPersistence;
  const maxActiveSessions = deps.maxActiveSessionsPerShop ?? DEFAULT_MAX_ACTIVE_SESSIONS_PER_SHOP;
  const requireUploadsReady = (): OrderStorageAdapter => {
    if (!deps.uploadsEnabled || !deps.storage) {
      throw createServiceUnavailableError(
        'Customer uploads are disabled by server configuration',
        'Customer uploads are currently unavailable. Please contact the print shop.',
      );
    }
    return deps.storage;
  };
  const requireActiveShopBySlug = async (rawSlug: string) => {
    const shop = await deps.shopRepos.findShopBySlug(parseWithSchema(ShopSlugSchema, rawSlug));
    if (!shop || !shop.isActive) throw createNotFoundError('Print shop not found');
    return shop;
  };
  const trackingBaseDeps = () => ({
    orders,
    shopRepos: deps.shopRepos,
    ...(deps.authRepos ? { authRepos: deps.authRepos } : {}),
    ...(deps.onOrderEvent ? { onOrderEvent: deps.onOrderEvent } : {}),
    now: getNow(),
  });

  return {
    async initCustomerUpload(rawShopSlug, rawInput): Promise<InitUploadSessionResponse> {
      const storage = requireUploadsReady();
      const shop = await requireActiveShopBySlug(rawShopSlug);
      const parsed = parseWithSchema(InitUploadSessionSchema, rawInput);
      const now = getNow();
      await assertShopAcceptingNewOrders(deps, shop, now);

      const activeSessions = await uploads.countActiveUploadSessionsForShop(shop.id, now);
      if (activeSessions >= maxActiveSessions) {
        throw createRateLimitedError('Shop upload session quota exceeded');
      }

      const candidateFiles = buildCandidateUploadFiles(storage.rootPrefix, shop.id, parsed.files);
      const sessionExpiresAt = new Date(
        now.getTime() + FILE_UPLOAD_POLICY.uploadSessionTtlMinutes * 60 * 1000,
      );
      const { session } = await uploads.createOrReuseUploadSession({
        shopId: shop.id,
        idempotencyKey: parsed.idempotencyKey,
        requestFingerprint: buildUploadSessionFingerprint(shop.id, parsed),
        customerName: parsed.customerName,
        printInstructions: parsed.printInstructions,
        expiryHours: parsed.expiryHours,
        downloadAuthorized: parsed.downloadAuthorized,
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

      const existingSession = await uploads.findUploadSessionById(shop.id, parsed.uploadSessionId);
      if (!existingSession) throw createNotFoundError('Upload session not found');

      const existingOrder = await orders.findOrderByUploadSessionId(shop.id, existingSession.id);
      const recovered = tryRecoverCompletedOrderResponse(
        existingSession,
        parsed.idempotencyKey,
        deps.trackingTokenSecret,
        existingOrder,
      );
      if (recovered) return recovered;
      await assertShopAcceptingNewOrders(deps, shop, now);

      const secret = prepareCommitTrackingSecret(existingSession, deps.trackingTokenSecret);
      const lockedSession = await uploads.beginUploadSessionCommit(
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
          orders,
          storage,
          lockedSession,
          secret.trackingTokenHash,
          now,
          Boolean(deps.externalMalwareScanEnabled),
        );
        await cleanup.enqueueCleanupJobIdempotent({
          shopId: shop.id,
          orderId: createdOrder.order.id,
          orderPrefix: buildOrderRootPrefix(storage.rootPrefix, shop.id, createdOrder.order.id),
          runAt: createdOrder.order.expiresAt,
        });
        await uploads.finalizeUploadSessionCommit(
          shop.id,
          lockedSession.id,
          createdOrder.order.id,
          secret.cipherText,
          now,
        );

        if (createdOrder.order.downloadAuthorized) {
          await recordOrderDownloadConsentAudit(
            deps.authRepos,
            shop.id,
            createdOrder.order.id,
            true,
          );
        }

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
        await uploads.rollbackUploadSessionCommit(shop.id, lockedSession.id);
        throw error;
      }
    },

    async trackCustomerOrder(rawToken): Promise<PublicOrderTrackingDto> {
      return executeTrackCustomerOrder(rawToken, orders, deps.shopRepos);
    },

    async updateCustomerDownloadConsent(rawToken, rawInput): Promise<PublicOrderTrackingDto> {
      return executeCustomerDownloadConsentUpdate({ rawToken, rawInput, ...trackingBaseDeps() });
    },

    async deleteCustomerOrderFiles(rawToken): Promise<PublicOrderTrackingDto> {
      return executeCustomerOrderFilePurge({
        rawToken,
        cleanup,
        layouts,
        storage: deps.storage,
        ...trackingBaseDeps(),
      });
    },

    async assertOrderFileAccessibleForOperator(shopId, orderId, fileId): Promise<OrderFileRecord> {
      return assertOrderFileReadyAndUnexpired(orders, shopId, orderId, fileId, getNow());
    },
  };
}
