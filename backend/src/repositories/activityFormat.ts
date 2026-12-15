import {
  resolveActivityDateBound,
  type ActivityFilterCategory,
  type ActivityItemCategory,
  type OrderEventActor,
  type OrderStatus,
  type ShopActivityItemDto,
  type ShopActivityQuery,
} from '@printdesk/contracts';

export interface RawShopAuditInput {
  id: string;
  action: string;
  actorEmail: string | null;
  targetType: string;
  targetId: string | null;
  orderNumber?: string | null;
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
  SHOP_DELETED: 'Deleted shop',
  OWNER_TRIAL_STARTED: 'Started PrintDesk trial subscription',
  SESSION_SHOP_SELECTED: 'Switched active shop session',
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
  ORDER_FILES_DELETED_BY_CUSTOMER: 'Customer deleted uploaded files before expiry',
  ORDER_FILE_DOWNLOAD_AUTHORIZED: 'Authorized original file download stream',
  ORDER_FILE_DOWNLOAD_STREAM_COMPLETED: 'Completed file download stream response',
  ORDER_FILE_DOWNLOAD_STREAM_FAILED: 'File download stream failed or interrupted',
  ORDER_FILE_DOWNLOAD_DENIED: 'Blocked unauthorized file download attempt',
  ORDER_FILE_STREAM_OPENED: 'Opened customer file stream for preview or print',
  ORDER_FILE_STREAM_DENIED: 'Blocked unauthorized customer file stream attempt',
  SAVED_LAYOUT_CREATED: 'Saved photo sheet layout',
  SAVED_LAYOUT_UPDATED: 'Updated saved layout',
  SAVED_LAYOUT_DELETED: 'Deleted saved layout',
  SAVED_LAYOUT_PRINTED: 'Printed saved layout',
};

export const DOWNLOAD_AUDIT_ACTIONS = [
  'ORDER_DOWNLOAD_CONSENT_GRANTED',
  'ORDER_DOWNLOAD_CONSENT_REVOKED',
  'ORDER_FILE_DOWNLOAD_AUTHORIZED',
  'ORDER_FILE_DOWNLOAD_STREAM_COMPLETED',
  'ORDER_FILE_DOWNLOAD_STREAM_FAILED',
  'ORDER_FILE_DOWNLOAD_DENIED',
] as const;

export const ORDER_AUDIT_ACTIONS = [
  'ORDER_CREATED',
  'ORDER_STATUS_CHANGED',
  'ORDER_FILES_DELETED_BY_CUSTOMER',
  'ORDER_FILE_STREAM_OPENED',
  'ORDER_FILE_STREAM_DENIED',
  'SAVED_LAYOUT_CREATED',
  'SAVED_LAYOUT_UPDATED',
  'SAVED_LAYOUT_DELETED',
  'SAVED_LAYOUT_PRINTED',
] as const;

export const STAFF_AUDIT_ACTIONS = [
  'SHOP_MEMBER_UPSERTED',
  'SHOP_MEMBER_ROLE_UPDATED',
  'SHOP_MEMBER_REMOVED',
  'SHOP_INVITATION_CREATED',
  'SHOP_INVITATION_REVOKED',
  'SHOP_INVITATION_ACCEPTED',
  'SHOP_INVITATION_DECLINED',
] as const;

export function resolveActivityCategory(
  action: string,
  source: 'AUDIT' | 'ORDER',
): ActivityItemCategory {
  if (source === 'ORDER') return 'ORDERS';
  if ((DOWNLOAD_AUDIT_ACTIONS as readonly string[]).includes(action)) return 'DOWNLOADS';
  if ((ORDER_AUDIT_ACTIONS as readonly string[]).includes(action)) return 'ORDERS';
  if ((STAFF_AUDIT_ACTIONS as readonly string[]).includes(action)) return 'STAFF';
  return 'SHOP';
}

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  RECEIVED: 'Received',
  IN_PROGRESS: 'In progress',
  READY_FOR_PICKUP: 'Ready for pickup',
  COLLECTED: 'Collected',
};

function formatOrderEventSummary(event: RawShopOrderEventInput): string {
  const ref = event.orderNumber ?? 'Print request';
  const toLabel = ORDER_STATUS_LABELS[event.toStatus] ?? event.toStatus;
  if (!event.fromStatus) return `${ref} received (${toLabel})`;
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

export function parseActivityCursorDate(cursor?: string): Date | undefined {
  const parsed = parseCursor(cursor);
  return parsed ? new Date(parsed.ts) : undefined;
}

function matchesActivityFilters(
  item: ShopActivityItemDto & { ts: number },
  filters: {
    category: ActivityFilterCategory;
    qLower?: string | undefined;
    actorLower?: string | undefined;
    orderLower?: string | undefined;
    fromMs?: number | undefined;
    toMs?: number | undefined;
  },
): boolean {
  if (filters.category !== 'ALL' && item.category !== filters.category) return false;
  if (filters.fromMs !== undefined && item.ts < filters.fromMs) return false;
  if (filters.toMs !== undefined && item.ts > filters.toMs) return false;
  if (filters.orderLower && !(item.orderNumber ?? '').toLowerCase().includes(filters.orderLower)) {
    return false;
  }
  if (filters.actorLower) {
    const actorText = (item.actorEmail ?? 'system customer').toLowerCase();
    if (!actorText.includes(filters.actorLower)) return false;
  }
  if (filters.qLower) {
    const haystack = [item.summary, item.action, item.actorEmail, item.orderNumber, item.targetType]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(filters.qLower)) return false;
  }
  return true;
}

/**
 * Merges, filters, and paginates shop audit logs and order events into a unified timeline.
 */
export function buildShopActivityPage(input: {
  audits: RawShopAuditInput[];
  orderEvents: RawShopOrderEventInput[];
  query: ShopActivityQuery;
}): { items: ShopActivityItemDto[]; nextCursor: string | null } {
  const parsedCursor = parseCursor(input.query.cursor);
  const filterState = {
    category: input.query.category,
    qLower: input.query.q?.toLowerCase(),
    actorLower: input.query.performedBy?.toLowerCase(),
    orderLower: input.query.orderNumber?.toLowerCase(),
    fromMs: input.query.from
      ? resolveActivityDateBound(input.query.from, 'start').getTime()
      : undefined,
    toMs: input.query.to ? resolveActivityDateBound(input.query.to, 'end').getTime() : undefined,
  };

  const auditItems: Array<ShopActivityItemDto & { ts: number }> = input.audits.map((a) => ({
    id: `audit:${a.id}`,
    source: 'AUDIT',
    category: resolveActivityCategory(a.action, 'AUDIT'),
    action: a.action,
    summary: AUDIT_ACTION_LABELS[a.action] ?? a.action.toLowerCase().replace(/_/g, ' '),
    actorEmail: a.actorEmail,
    targetType: a.targetType,
    targetId: a.targetId,
    orderNumber: a.orderNumber ?? null,
    createdAt: a.createdAt.toISOString(),
    ts: a.createdAt.getTime(),
  }));

  const orderItems: Array<ShopActivityItemDto & { ts: number }> = input.orderEvents.map((e) => ({
    id: `order:${e.id}`,
    source: 'ORDER',
    category: 'ORDERS',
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
      if (parsedCursor) {
        const beforeCursor =
          item.ts < parsedCursor.ts ||
          (item.ts === parsedCursor.ts && item.id.localeCompare(parsedCursor.id) < 0);
        if (!beforeCursor) return false;
      }
      return matchesActivityFilters(item, filterState);
    })
    .sort((a, b) => b.ts - a.ts || b.id.localeCompare(a.id));

  const hasMore = merged.length > input.query.limit;
  const page = merged.slice(0, input.query.limit).map(({ ts: _ts, ...dto }) => dto);
  const last = page[page.length - 1];
  return {
    items: page,
    nextCursor: hasMore && last ? `${last.createdAt}::${last.id}` : null,
  };
}
