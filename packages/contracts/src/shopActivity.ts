import { z } from 'zod';

export const ACTIVITY_ITEM_CATEGORIES = ['ORDERS', 'DOWNLOADS', 'SHOP', 'STAFF'] as const;
export type ActivityItemCategory = (typeof ACTIVITY_ITEM_CATEGORIES)[number];

export const ACTIVITY_FILTER_CATEGORIES = ['ALL', ...ACTIVITY_ITEM_CATEGORIES] as const;
export type ActivityFilterCategory = (typeof ACTIVITY_FILTER_CATEGORIES)[number];

export const ActivityItemCategorySchema = z.enum(ACTIVITY_ITEM_CATEGORIES);
export const ActivityFilterCategorySchema = z.enum(ACTIVITY_FILTER_CATEGORIES);

export const ACTIVITY_CATEGORY_META: ReadonlyArray<{
  value: ActivityFilterCategory;
  label: string;
}> = [
  { value: 'ALL', label: 'All categories' },
  { value: 'ORDERS', label: 'Orders & Printing' },
  { value: 'DOWNLOADS', label: 'Downloads & Consent' },
  { value: 'SHOP', label: 'Shop & Settings' },
  { value: 'STAFF', label: 'Staff & Roles' },
];

export const ACTIVITY_CATEGORY_LABELS: Record<ActivityItemCategory, string> = {
  ORDERS: 'Orders & Printing',
  DOWNLOADS: 'Downloads & Consent',
  SHOP: 'Shop & Settings',
  STAFF: 'Staff & Roles',
};

function optionalQueryText(maxLength: number) {
  return z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    z.string().trim().min(1).max(maxLength).optional(),
  );
}

const DATE_OR_DATETIME_RE = /^\d{4}-\d{2}-\d{2}(T.+)?$/;

const optionalDateFilter = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
  z
    .string()
    .trim()
    .regex(DATE_OR_DATETIME_RE, 'Use YYYY-MM-DD date format')
    .refine((val) => Number.isFinite(Date.parse(val)), 'Invalid date filter')
    .optional(),
);

export function resolveActivityDateBound(raw: string, bound: 'start' | 'end'): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return new Date(`${raw}${bound === 'start' ? 'T00:00:00.000Z' : 'T23:59:59.999Z'}`);
  }
  return new Date(raw);
}

export const ShopActivityQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(50).default(25),
    cursor: optionalQueryText(160),
    q: optionalQueryText(100),
    category: ActivityFilterCategorySchema.default('ALL'),
    performedBy: optionalQueryText(120),
    orderNumber: optionalQueryText(40),
    from: optionalDateFilter,
    to: optionalDateFilter,
  })
  .superRefine((val, ctx) => {
    if (val.from && val.to) {
      const fromMs = resolveActivityDateBound(val.from, 'start').getTime();
      const toMs = resolveActivityDateBound(val.to, 'end').getTime();
      if (fromMs > toMs) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['from'],
          message: 'Start date must be on or before end date',
        });
      }
    }
  });
export type ShopActivityQuery = z.infer<typeof ShopActivityQuerySchema>;

export const ShopActivitySourceSchema = z.enum(['AUDIT', 'ORDER']);
export type ShopActivitySource = z.infer<typeof ShopActivitySourceSchema>;

export const ShopActivityItemDtoSchema = z.object({
  id: z.string().min(1),
  source: ShopActivitySourceSchema,
  category: ActivityItemCategorySchema.optional(),
  action: z.string().min(1),
  summary: z.string().min(1),
  actorEmail: z.string().nullable(),
  targetType: z.string().min(1),
  targetId: z.string().nullable(),
  orderNumber: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type ShopActivityItemDto = z.infer<typeof ShopActivityItemDtoSchema>;

export const ShopActivityResponseSchema = z.object({
  items: z.array(ShopActivityItemDtoSchema),
  nextCursor: z.string().nullable(),
});
export type ShopActivityResponse = z.infer<typeof ShopActivityResponseSchema>;
