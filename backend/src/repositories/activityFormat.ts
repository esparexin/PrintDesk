import type { OrderEventActor, OrderStatus, ShopActivityItemDto } from '@printdesk/contracts';

export interface RawShopAuditInput {
  id: string;
  action: string;
  actorEmail: string | null;
  targetType: string;
  targetId: string | null;
  createdAt: Date;
}

export interface RawShopOrderEventInput {
  id: string;
  orderId: string;
  orderNumber: string | null;
  actorType: OrderEventActor;
  actorEmail: string | null;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  createdAt: Date;
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  SHOP_CREATED: 'Created print shop',
  SHOP_UPDATED: 'Updated shop settings',
  SHOP_PROFILE_UPDATED: 'Updated shop profile',
  SHOP_LOGO_UPDATED: 'Updated shop logo',
  SHOP_LOGO_REMOVED: 'Removed shop logo',
  SHOP_ARCHIVED: 'Archived shop',
  SHOP_RESTORED: 'Restored shop',
  SHOP_MEMBER_UPSERTED: 'Updated team member role',
  SHOP_MEMBER_ROLE_UPDATED: 'Updated team member role',
  SHOP_MEMBER_REMOVED: 'Removed team member',
  SHOP_INVITATION_CREATED: 'Sent staff invitation',
  SHOP_INVITATION_REVOKED: 'Revoked staff invitation',
  SHOP_INVITATION_ACCEPTED: 'Accepted staff invitation',
  SHOP_INVITATION_DECLINED: 'Declined staff invitation',
  ORDER_CREATED: 'Customer submitted print request',
  ORDER_STATUS_CHANGED: 'Updated print request status',
  ORDER_DOWNLOAD_CONSENT_GRANTED: 'Customer enabled file download permission',
  ORDER_DOWNLOAD_CONSENT_REVOKED: 'Customer revoked file download permission',
  ORDER_FILE_DOWNLOAD_AUTHORIZED: 'Authorized original file download stream',
  ORDER_FILE_DOWNLOAD_STREAM_COMPLETED: 'Completed file download stream response',
  ORDER_FILE_DOWNLOAD_STREAM_FAILED: 'File download stream failed or interrupted',
  ORDER_FILE_DOWNLOAD_DENIED: 'Blocked unauthorized file download attempt',
  SAVED_LAYOUT_CREATED: 'Saved photo sheet layout',
  SAVED_LAYOUT_UPDATED: 'Updated saved layout',
  SAVED_LAYOUT_DELETED: 'Deleted saved layout',
  SAVED_LAYOUT_PRINTED: 'Printed saved layout',
};

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  RECEIVED: 'Received',
  IN_PROGRESS: 'In progress',
  READY_FOR_PICKUP: 'Ready for pickup',
  COLLECTED: 'Collected',
};

function formatOrderEventSummary(event: RawShopOrderEventInput): string {
  const ref = event.orderNumber ?? 'Print request';
  const toLabel = ORDER_STATUS_LABELS[event.toStatus] ?? event.toStatus;
  if (!event.fromStatus) {
    return `${ref} received (${toLabel})`;
  }
  const fromLabel = ORDER_STATUS_LABELS[event.fromStatus] ?? event.fromStatus;
  return `${ref} moved from ${fromLabel} to ${toLabel}`;
}

function parseCursor(cursor?: string): { ts: number; id: string } | null {
  if (!cursor) return null;
  const sep = cursor.indexOf('::');
  if (sep <= 0) return null;
  const ts = Date.parse(cursor.slice(0, sep));
  const id = cursor.slice(sep + 2);
  return Number.isFinite(ts) && id.length > 0 ? { ts, id } : null;
}

/**
 * Extracts timestamp upper bound for DB pre-filtering from an opaque activity cursor.
 */
export function parseActivityCursorDate(cursor?: string): Date | undefined {
  const parsed = parseCursor(cursor);
  return parsed ? new Date(parsed.ts) : undefined;
}

/**
 * Merges shop audit logs and order events into a unified chronological owner timeline.
 */
export function buildShopActivityPage(input: {
  audits: RawShopAuditInput[];
  orderEvents: RawShopOrderEventInput[];
  limit: number;
  cursor?: string;
}): { items: ShopActivityItemDto[]; nextCursor: string | null } {
  const parsedCursor = parseCursor(input.cursor);
  const auditItems: Array<ShopActivityItemDto & { ts: number }> = input.audits.map((a) => ({
    id: `audit:${a.id}`,
    source: 'AUDIT',
    action: a.action,
    summary: AUDIT_ACTION_LABELS[a.action] ?? a.action.toLowerCase().replace(/_/g, ' '),
    actorEmail: a.actorEmail,
    targetType: a.targetType,
    targetId: a.targetId,
    orderNumber: null,
    createdAt: a.createdAt.toISOString(),
    ts: a.createdAt.getTime(),
  }));

  const orderItems: Array<ShopActivityItemDto & { ts: number }> = input.orderEvents.map((e) => ({
    id: `order:${e.id}`,
    source: 'ORDER',
    action: e.fromStatus ? 'ORDER_STATUS_TRANSITION' : 'ORDER_SUBMITTED',
    summary: formatOrderEventSummary(e),
    actorEmail: e.actorEmail,
    targetType: 'ORDER',
    targetId: e.orderId,
    orderNumber: e.orderNumber,
    createdAt: e.createdAt.toISOString(),
    ts: e.createdAt.getTime(),
  }));

  const merged = [...auditItems, ...orderItems]
    .filter((item) => {
      if (!parsedCursor) return true;
      return (
        item.ts < parsedCursor.ts ||
        (item.ts === parsedCursor.ts && item.id.localeCompare(parsedCursor.id) < 0)
      );
    })
    .sort((a, b) => b.ts - a.ts || b.id.localeCompare(a.id));

  const hasMore = merged.length > input.limit;
  const page = merged.slice(0, input.limit).map(({ ts: _ts, ...dto }) => dto);
  const last = page[page.length - 1];
  return {
    items: page,
    nextCursor: hasMore && last ? `${last.createdAt}::${last.id}` : null,
  };
}
