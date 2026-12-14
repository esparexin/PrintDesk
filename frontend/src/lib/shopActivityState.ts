import {
  ACTIVITY_CATEGORY_LABELS,
  ACTIVITY_CATEGORY_META,
  type ActivityFilterCategory,
  type ShopActivityItemDto,
} from '@printdesk/contracts';

export interface ShopActivityFilters {
  q: string;
  category: ActivityFilterCategory;
  performedBy: string;
  orderNumber: string;
  from: string;
  to: string;
}

export const DEFAULT_ACTIVITY_FILTERS: ShopActivityFilters = {
  q: '',
  category: 'ALL',
  performedBy: '',
  orderNumber: '',
  from: '',
  to: '',
};

export const ACTIVITY_CATEGORY_OPTIONS = ACTIVITY_CATEGORY_META;

export function hasActiveActivityFilters(filters: ShopActivityFilters): boolean {
  return Boolean(
    filters.q.trim() ||
    filters.category !== 'ALL' ||
    filters.performedBy.trim() ||
    filters.orderNumber.trim() ||
    filters.from ||
    filters.to,
  );
}

export function getActivityMetaLine(item: ShopActivityItemDto): string {
  const catLabel = item.category
    ? ACTIVITY_CATEGORY_LABELS[item.category]
    : item.source === 'ORDER'
      ? ACTIVITY_CATEGORY_LABELS.ORDERS
      : ACTIVITY_CATEGORY_LABELS.SHOP;
  const actor = item.actorEmail ?? 'System / Customer';
  return item.orderNumber
    ? `${catLabel} · ${actor} · ${item.orderNumber}`
    : `${catLabel} · ${actor}`;
}
