import {
  createConflictError,
  normalizeOptionalFields,
  type SavedLayoutRecord,
  type SavedLayoutRepository,
} from '@printdesk/server-core';

const sanitizeItems = (items: SavedLayoutRecord['items']) =>
  items.map((item) => normalizeOptionalFields(item, ['background']));

function assertUniqueLayoutName(
  rows: readonly SavedLayoutRecord[],
  shopId: string,
  orderId: string,
  name: string,
  excludeLayoutId?: string,
): void {
  const duplicate = rows.some(
    (r) =>
      r.id !== excludeLayoutId && r.shopId === shopId && r.orderId === orderId && r.name === name,
  );
  if (duplicate) {
    throw createConflictError('A layout with this name already exists for this order');
  }
}

export function createInMemorySavedLayoutRepo(): SavedLayoutRepository {
  let seq = 1;
  const rows: SavedLayoutRecord[] = [];
  const nextId = () => `lay_${(seq++).toString(16).padStart(20, '0')}`;
  const findScoped = (shopId: string, orderId: string, layoutId: string) =>
    rows.find((r) => r.id === layoutId && r.shopId === shopId && r.orderId === orderId) ?? null;

  return {
    async listByOrderScoped(shopId, orderId) {
      return rows
        .filter((r) => r.shopId === shopId && r.orderId === orderId)
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
    },

    async countByOrderScoped(shopId, orderId) {
      return rows.filter((r) => r.shopId === shopId && r.orderId === orderId).length;
    },

    async findByIdScoped(shopId, orderId, layoutId) {
      return findScoped(shopId, orderId, layoutId);
    },

    async create(input) {
      assertUniqueLayoutName(rows, input.shopId, input.orderId, input.name);
      const now = new Date();
      const rec: SavedLayoutRecord = {
        id: nextId(),
        shopId: input.shopId,
        orderId: input.orderId,
        name: input.name,
        printStatus: 'PENDING_PRINT',
        canvas: input.canvas,
        items: sanitizeItems(input.items),
        createdByUserId: input.actorUserId,
        updatedByUserId: input.actorUserId,
        lastPrintedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      rows.push(rec);
      return rec;
    },

    async updateScoped(shopId, orderId, layoutId, input) {
      const target = findScoped(shopId, orderId, layoutId);
      if (!target) return null;
      if (input.name !== undefined) {
        assertUniqueLayoutName(rows, shopId, orderId, input.name, layoutId);
        target.name = input.name;
      }
      target.canvas = input.canvas;
      target.items = sanitizeItems(input.items);
      target.updatedByUserId = input.actorUserId;
      target.updatedAt = new Date();
      return target;
    },

    async updatePrintStatusScoped(shopId, orderId, layoutId, printStatus, actorUserId, now) {
      const target = findScoped(shopId, orderId, layoutId);
      if (!target) return null;
      target.printStatus = printStatus;
      target.updatedByUserId = actorUserId;
      if (printStatus === 'PRINTED') target.lastPrintedAt = now;
      target.updatedAt = now;
      return target;
    },

    async deleteScoped(shopId, orderId, layoutId) {
      const idx = rows.findIndex(
        (r) => r.id === layoutId && r.shopId === shopId && r.orderId === orderId,
      );
      if (idx === -1) return false;
      rows.splice(idx, 1);
      return true;
    },

    async deleteByOrderScoped(shopId, orderId) {
      let deleted = 0;
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        if (rows[i]?.shopId === shopId && rows[i]?.orderId === orderId) {
          rows.splice(i, 1);
          deleted += 1;
        }
      }
      return deleted;
    },
  };
}
