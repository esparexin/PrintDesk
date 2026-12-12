import { z } from 'zod';
import {
  EDITOR_RESOURCE_LIMITS,
  LayoutPlacementSchema,
  SheetCanvasSpecSchema,
} from './layoutGeometry.js';
import { LayoutPrintStatusSchema } from './status.js';

export const LAYOUT_ROUTES = {
  listLayouts: '/api/v1/shops/:shopId/orders/:orderId/layouts',
  createLayout: '/api/v1/shops/:shopId/orders/:orderId/layouts',
  getLayout: '/api/v1/shops/:shopId/orders/:orderId/layouts/:layoutId',
  updateLayout: '/api/v1/shops/:shopId/orders/:orderId/layouts/:layoutId',
  updateLayoutStatus: '/api/v1/shops/:shopId/orders/:orderId/layouts/:layoutId/status',
  deleteLayout: '/api/v1/shops/:shopId/orders/:orderId/layouts/:layoutId',
} as const;

export const LayoutNameSchema = z
  .string()
  .trim()
  .min(1, { message: 'Please enter a layout name.' })
  .max(80, { message: 'Layout name must be 80 characters or fewer.' });

export const CreateSavedLayoutSchema = z.object({
  name: LayoutNameSchema,
  canvas: SheetCanvasSpecSchema,
  items: z
    .array(LayoutPlacementSchema)
    .min(1, { message: 'Add at least one image to save the layout.' })
    .max(EDITOR_RESOURCE_LIMITS.maxItemsPerLayout),
});
export type CreateSavedLayoutInput = z.infer<typeof CreateSavedLayoutSchema>;

export const UpdateSavedLayoutSchema = z.object({
  name: LayoutNameSchema.optional(),
  canvas: SheetCanvasSpecSchema,
  items: z
    .array(LayoutPlacementSchema)
    .min(1, { message: 'Layout must contain at least one image.' })
    .max(EDITOR_RESOURCE_LIMITS.maxItemsPerLayout),
});
export type UpdateSavedLayoutInput = z.infer<typeof UpdateSavedLayoutSchema>;

export const UpdateSavedLayoutStatusSchema = z.object({
  printStatus: LayoutPrintStatusSchema,
});
export type UpdateSavedLayoutStatusInput = z.infer<typeof UpdateSavedLayoutStatusSchema>;

export const SavedLayoutSummaryDtoSchema = z.object({
  id: z.string().min(1),
  shopId: z.string().min(1),
  orderId: z.string().min(1),
  name: z.string().min(1),
  printStatus: LayoutPrintStatusSchema,
  pageCount: z.number().int().min(1),
  itemsCount: z.number().int().min(1),
  lastPrintedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type SavedLayoutSummaryDto = z.infer<typeof SavedLayoutSummaryDtoSchema>;

export const SavedLayoutDetailDtoSchema = SavedLayoutSummaryDtoSchema.extend({
  canvas: SheetCanvasSpecSchema,
  items: z.array(LayoutPlacementSchema),
});
export type SavedLayoutDetailDto = z.infer<typeof SavedLayoutDetailDtoSchema>;

export const SavedLayoutListResponseSchema = z.object({
  items: z.array(SavedLayoutSummaryDtoSchema),
});
export type SavedLayoutListResponse = z.infer<typeof SavedLayoutListResponseSchema>;
