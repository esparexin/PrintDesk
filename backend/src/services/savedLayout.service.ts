import {
  CreateSavedLayoutSchema,
  EDITOR_RESOURCE_LIMITS,
  isAssetReadyForAccess,
  UpdateSavedLayoutSchema,
  UpdateSavedLayoutStatusSchema,
  type LayoutPlacement,
  type SavedLayoutDetailDto,
  type SavedLayoutListResponse,
  type SavedLayoutSummaryDto,
} from '@printdesk/contracts';
import {
  createForbiddenError,
  createNotFoundError,
  createValidationError,
  parseWithSchema,
  type MongoOrderPersistence,
  type OrderFileRecord,
  type SavedLayoutRecord,
} from '@printdesk/server-core';

export interface SavedLayoutServiceDeps {
  orders: MongoOrderPersistence['orders'];
  layouts: MongoOrderPersistence['layouts'];
  now?: () => Date;
}

function toSummaryDto(record: SavedLayoutRecord): SavedLayoutSummaryDto {
  return {
    id: record.id,
    shopId: record.shopId,
    orderId: record.orderId,
    name: record.name,
    printStatus: record.printStatus,
    pageCount: record.canvas.pageCount,
    itemsCount: record.items.length,
    lastPrintedAt: record.lastPrintedAt ? record.lastPrintedAt.toISOString() : null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toDetailDto(record: SavedLayoutRecord): SavedLayoutDetailDto {
  return {
    ...toSummaryDto(record),
    canvas: record.canvas,
    items: record.items,
  };
}

function validatePlacementAssets(
  orderFiles: readonly OrderFileRecord[],
  items: readonly LayoutPlacement[],
  pageCount: number,
): void {
  const byId = new Map(orderFiles.map((f) => [f.id, f]));
  for (const item of items) {
    if (item.pageIndex >= pageCount) {
      throw createValidationError('Placed item page index exceeds configured canvas pages');
    }
    const matched = byId.get(item.fileId);
    if (!matched || matched.assetId !== item.assetId) {
      throw createValidationError('Saved layout references an invalid or cross-order file');
    }
    if (!isAssetReadyForAccess(matched.scanStatus)) {
      throw createForbiddenError('Only verified customer images can be saved to layouts');
    }
    if (matched.mimeType === 'application/pdf') {
      throw createValidationError('Saved layouts support customer images only');
    }
  }
}

export interface SavedLayoutService {
  listLayouts(shopId: string, orderId: string): Promise<SavedLayoutListResponse>;
  getLayout(shopId: string, orderId: string, layoutId: string): Promise<SavedLayoutDetailDto>;
  createLayout(
    shopId: string,
    orderId: string,
    actorUserId: string,
    rawBody: unknown,
  ): Promise<SavedLayoutDetailDto>;
  updateLayout(
    shopId: string,
    orderId: string,
    layoutId: string,
    actorUserId: string,
    rawBody: unknown,
  ): Promise<SavedLayoutDetailDto>;
  updateLayoutStatus(
    shopId: string,
    orderId: string,
    layoutId: string,
    actorUserId: string,
    rawBody: unknown,
  ): Promise<SavedLayoutSummaryDto>;
  deleteLayout(shopId: string, orderId: string, layoutId: string): Promise<void>;
}

/**
 * Creates shop- and order-scoped SavedLayout CRUD + print status operations enforcing CLEAN & expiry rules.
 */
export function createSavedLayoutService(deps: SavedLayoutServiceDeps): SavedLayoutService {
  const getNow = deps.now ?? (() => new Date());

  async function requireActiveOrder(shopId: string, orderId: string) {
    const found = await deps.orders.findOrderByIdScoped(shopId, orderId);
    if (!found) throw createNotFoundError('Print request not found');
    if (found.order.expiresAt.getTime() <= getNow().getTime()) {
      throw createForbiddenError('Order expired and saved layouts are no longer accessible');
    }
    return found;
  }

  return {
    async listLayouts(shopId, orderId) {
      await requireActiveOrder(shopId, orderId);
      const rows = await deps.layouts.listByOrderScoped(shopId, orderId);
      return { items: rows.map(toSummaryDto) };
    },

    async getLayout(shopId, orderId, layoutId) {
      await requireActiveOrder(shopId, orderId);
      const found = await deps.layouts.findByIdScoped(shopId, orderId, layoutId);
      if (!found) throw createNotFoundError('Saved layout not found');
      return toDetailDto(found);
    },

    async createLayout(shopId, orderId, actorUserId, rawBody) {
      const parsed = parseWithSchema(CreateSavedLayoutSchema, rawBody);
      const { files } = await requireActiveOrder(shopId, orderId);
      validatePlacementAssets(files, parsed.items, parsed.canvas.pageCount);
      const existingCount = await deps.layouts.countByOrderScoped(shopId, orderId);
      if (existingCount >= EDITOR_RESOURCE_LIMITS.maxLayoutsPerOrder) {
        throw createValidationError(
          `Maximum ${EDITOR_RESOURCE_LIMITS.maxLayoutsPerOrder} saved layouts allowed per order`,
        );
      }
      const created = await deps.layouts.create({
        shopId,
        orderId,
        name: parsed.name,
        canvas: parsed.canvas,
        items: parsed.items,
        actorUserId,
      });
      return toDetailDto(created);
    },

    async updateLayout(shopId, orderId, layoutId, actorUserId, rawBody) {
      const parsed = parseWithSchema(UpdateSavedLayoutSchema, rawBody);
      const { files } = await requireActiveOrder(shopId, orderId);
      validatePlacementAssets(files, parsed.items, parsed.canvas.pageCount);
      const updated = await deps.layouts.updateScoped(shopId, orderId, layoutId, {
        name: parsed.name,
        canvas: parsed.canvas,
        items: parsed.items,
        actorUserId,
      });
      if (!updated) throw createNotFoundError('Saved layout not found');
      return toDetailDto(updated);
    },

    async updateLayoutStatus(shopId, orderId, layoutId, actorUserId, rawBody) {
      const parsed = parseWithSchema(UpdateSavedLayoutStatusSchema, rawBody);
      await requireActiveOrder(shopId, orderId);
      const updated = await deps.layouts.updatePrintStatusScoped(
        shopId,
        orderId,
        layoutId,
        parsed.printStatus,
        actorUserId,
        getNow(),
      );
      if (!updated) throw createNotFoundError('Saved layout not found');
      return toSummaryDto(updated);
    },

    async deleteLayout(shopId, orderId, layoutId) {
      await requireActiveOrder(shopId, orderId);
      const removed = await deps.layouts.deleteScoped(shopId, orderId, layoutId);
      if (!removed) throw createNotFoundError('Saved layout not found');
    },
  };
}
