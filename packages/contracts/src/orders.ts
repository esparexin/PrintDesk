import { z } from 'zod';
import { createPaginatedResponseSchema, PaginationQuerySchema } from './api.js';
import {
  AssetScanStatusSchema,
  DEFAULT_FILE_EXPIRY_HOURS,
  extractSupportedFileExtension,
  FILE_UPLOAD_POLICY,
  FileExpiryHoursSchema,
  isExtensionMatchingMimeType,
  OrderAssetStageSchema,
  SupportedUploadMimeTypeSchema,
  TargetV1FileExtensionSchema,
} from './formats.js';
import { ShopSlugSchema } from './shop.js';
import { OrderNumberSchema, OrderStatusSchema, StorageCleanupStatusSchema } from './status.js';

export const ORDER_ROUTES = {
  initUpload: '/api/v1/public/shops/:shopSlug/uploads/init',
  createOrder: '/api/v1/public/shops/:shopSlug/orders',
  trackOrder: '/api/v1/public/orders/:trackingToken',
  updateTrackingDownloadConsent: '/api/v1/public/orders/:trackingToken/download-consent',
  listOrders: '/api/v1/shops/:shopId/orders',
  orderEventsSse: '/api/v1/shops/:shopId/orders/events',
  orderDetail: '/api/v1/shops/:shopId/orders/:orderId',
  orderFileStream: '/api/v1/shops/:shopId/orders/:orderId/files/:fileId/stream',
  orderFileDownload: '/api/v1/shops/:shopId/orders/:orderId/files/:fileId/download',
  updateOrderStatus: '/api/v1/shops/:shopId/orders/:orderId/status',
} as const;

export const IdempotencyKeySchema = z
  .string()
  .trim()
  .min(16)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/);

export const OriginalFilenameSchema = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .refine((name) => !/[\\/\r\n\0]/.test(name), {
    message: 'Filename contains disallowed path characters',
  })
  .refine((name) => extractSupportedFileExtension(name) !== null, {
    message: 'File format is not in supported V1 formats',
  });

export const UploadManifestFileInputSchema = z
  .object({
    clientFileId: z.string().trim().min(1).max(64),
    originalFilename: OriginalFilenameSchema,
    mimeType: SupportedUploadMimeTypeSchema,
    sizeBytes: z
      .number()
      .int()
      .min(FILE_UPLOAD_POLICY.minBytes)
      .max(FILE_UPLOAD_POLICY.maxFileSizeBytes),
  })
  .superRefine((file, ctx) => {
    const ext = extractSupportedFileExtension(file.originalFilename);
    if (ext && !isExtensionMatchingMimeType(ext, file.mimeType)) {
      ctx.addIssue({
        code: 'custom',
        path: ['mimeType'],
        message: 'File MIME type does not match its filename extension',
      });
    }
  });
export type UploadManifestFileInput = z.infer<typeof UploadManifestFileInputSchema>;

export const InitUploadSessionSchema = z.object({
  customerName: z
    .string()
    .trim()
    .min(1, { message: 'Please enter your name.' })
    .max(80, { message: 'Name must be 80 characters or fewer.' }),
  printInstructions: z
    .string()
    .trim()
    .max(1000, { message: 'Print instructions must be 1,000 characters or fewer.' })
    .default(''),
  expiryHours: FileExpiryHoursSchema.default(DEFAULT_FILE_EXPIRY_HOURS),
  downloadAuthorized: z.boolean().default(false),
  idempotencyKey: IdempotencyKeySchema,
  files: z
    .array(UploadManifestFileInputSchema)
    .min(1, { message: 'Select at least one PDF or photo to print.' })
    .max(FILE_UPLOAD_POLICY.maxFilesPerOrder, {
      message: `Maximum ${FILE_UPLOAD_POLICY.maxFilesPerOrder} files allowed per request.`,
    })
    .superRefine((files, ctx) => {
      const totalBytes = files.reduce((sum, file) => sum + file.sizeBytes, 0);
      if (totalBytes > FILE_UPLOAD_POLICY.maxTotalOrderBytes) {
        ctx.addIssue({
          code: 'custom',
          message: 'Combined order size exceeds the 150 MB limit',
        });
      }
    }),
});
export type InitUploadSessionInput = z.infer<typeof InitUploadSessionSchema>;

export const InitUploadGrantDtoSchema = z.object({
  clientFileId: z.string().min(1),
  uploadId: z.string().min(1),
  uploadUrl: z.string().url(),
  expiresInSeconds: z.number().int().positive(),
  requiredHeaders: z.record(z.string(), z.string()),
});
export type InitUploadGrantDto = z.infer<typeof InitUploadGrantDtoSchema>;

export const InitUploadSessionResponseSchema = z.object({
  uploadSessionId: z.string().min(1),
  expiresAt: z.iso.datetime(),
  grants: z.array(InitUploadGrantDtoSchema),
});
export type InitUploadSessionResponse = z.infer<typeof InitUploadSessionResponseSchema>;

export const CreateOrderSchema = z.object({
  uploadSessionId: z.string().trim().min(1),
  idempotencyKey: IdempotencyKeySchema,
});
export type CreateOrderInput = z.infer<typeof CreateOrderSchema>;

export const CreateOrderResponseSchema = z.object({
  orderNumber: OrderNumberSchema,
  status: OrderStatusSchema,
  trackingToken: z.string().min(32),
  trackingPath: z.string().min(1),
  expiresAt: z.iso.datetime(),
  filesCount: z.number().int().min(1),
});
export type CreateOrderResponse = z.infer<typeof CreateOrderResponseSchema>;

export const PublicOrderFileDtoSchema = z
  .object({
    id: z.string().min(1),
    originalFilename: OriginalFilenameSchema,
    extension: TargetV1FileExtensionSchema,
    mimeType: SupportedUploadMimeTypeSchema,
    sizeBytes: z.number().int().nonnegative(),
    scanStatus: AssetScanStatusSchema,
    failureReason: z.string().nullable(),
  })
  .strict();
export type PublicOrderFileDto = z.infer<typeof PublicOrderFileDtoSchema>;

export const PublicOrderTrackingDtoSchema = z
  .object({
    shopName: z.string().min(1),
    shopSlug: ShopSlugSchema,
    orderNumber: OrderNumberSchema,
    status: OrderStatusSchema,
    downloadAuthorized: z.boolean(),
    downloadConsentUpdatedAt: z.iso.datetime().nullable(),
    filesCount: z.number().int().min(0),
    files: z.array(PublicOrderFileDtoSchema),
    submittedAt: z.iso.datetime(),
    expiresAt: z.iso.datetime(),
  })
  .strict();
export type PublicOrderTrackingDto = z.infer<typeof PublicOrderTrackingDtoSchema>;

export const UpdateOrderDownloadConsentSchema = z.object({ downloadAuthorized: z.boolean() });
export type UpdateOrderDownloadConsentInput = z.infer<typeof UpdateOrderDownloadConsentSchema>;

export const OperatorOrderFileDtoSchema = z
  .object({
    id: z.string().min(1),
    assetId: z.string().min(1),
    originalFilename: OriginalFilenameSchema,
    extension: TargetV1FileExtensionSchema,
    mimeType: SupportedUploadMimeTypeSchema,
    sizeBytes: z.number().int().nonnegative(),
    stage: OrderAssetStageSchema.nullable(),
    scanStatus: AssetScanStatusSchema,
    failureReason: z.string().nullable(),
  })
  .strict();
export type OperatorOrderFileDto = z.infer<typeof OperatorOrderFileDtoSchema>;

export const OperatorOrderSummaryDtoSchema = z.object({
  id: z.string().min(1),
  shopId: z.string().min(1),
  orderNumber: OrderNumberSchema,
  customerName: z.string().min(1),
  status: OrderStatusSchema,
  downloadAuthorized: z.boolean(),
  downloadConsentUpdatedAt: z.iso.datetime().nullable(),
  filesCount: z.number().int().nonnegative(),
  storageCleanupStatus: StorageCleanupStatusSchema,
  uploadCompletedAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  createdAt: z.iso.datetime(),
});
export type OperatorOrderSummaryDto = z.infer<typeof OperatorOrderSummaryDtoSchema>;

export const OperatorOrderDetailDtoSchema = OperatorOrderSummaryDtoSchema.extend({
  printInstructions: z.string(),
  files: z.array(OperatorOrderFileDtoSchema),
});
export type OperatorOrderDetailDto = z.infer<typeof OperatorOrderDetailDtoSchema>;

export const OperatorOrderListQuerySchema = PaginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  status: OrderStatusSchema.optional(),
});
export type OperatorOrderListQuery = z.infer<typeof OperatorOrderListQuerySchema>;

export const OperatorOrderListResponseSchema = createPaginatedResponseSchema(
  OperatorOrderSummaryDtoSchema,
);
export type OperatorOrderListResponse = z.infer<typeof OperatorOrderListResponseSchema>;

export const UpdateOrderStatusSchema = z.object({ status: OrderStatusSchema });
export type UpdateOrderStatusInput = z.infer<typeof UpdateOrderStatusSchema>;

export const ORDER_SSE_EVENT_NAMES = [
  'connected',
  'order.created',
  'order.updated',
  'order.file_updated',
] as const;

export const OperatorOrderSseEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('connected'),
    shopId: z.string().min(1),
    timestamp: z.iso.datetime(),
  }),
  z.object({
    type: z.literal('order.created'),
    shopId: z.string().min(1),
    order: OperatorOrderSummaryDtoSchema,
  }),
  z.object({
    type: z.literal('order.updated'),
    shopId: z.string().min(1),
    order: OperatorOrderSummaryDtoSchema,
  }),
  z.object({
    type: z.literal('order.file_updated'),
    shopId: z.string().min(1),
    orderId: z.string().min(1),
    file: OperatorOrderFileDtoSchema,
  }),
]);
export type OperatorOrderSseEvent = z.infer<typeof OperatorOrderSseEventSchema>;
