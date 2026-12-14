import { z } from 'zod';
import { EmailSchema } from './auth.js';

export const SHOP_LOGO_POLICY = {
  allowedExtensions: ['png', 'jpg', 'jpeg', 'webp'] as const,
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'] as const,
  maxFileSizeBytes: 2 * 1024 * 1024,
  minBytes: 1,
} as const;

export type ShopLogoMimeType = (typeof SHOP_LOGO_POLICY.allowedMimeTypes)[number];
export type ShopLogoExtension = (typeof SHOP_LOGO_POLICY.allowedExtensions)[number];

export const ShopLogoMimeTypeSchema = z.enum(SHOP_LOGO_POLICY.allowedMimeTypes);

export const SHOP_PHONE_REGEX = /^[+\d][\d\s()-]{6,18}\d$/;
export const SHOP_PIN_CODE_REGEX = /^\d{6}$/;

export const ShopPhoneSchema = z
  .string()
  .trim()
  .regex(SHOP_PHONE_REGEX, 'Enter a valid phone number (8 to 20 digits)');

export const ShopPinCodeSchema = z
  .string()
  .trim()
  .regex(SHOP_PIN_CODE_REGEX, 'Enter a valid 6-digit PIN code');

/** Parses optional string or explicit empty string (used to clear a persisted optional field via $unset). */
function clearableField<T extends z.ZodType<string>>(schema: T) {
  return z.preprocess(
    (v) => (typeof v === 'string' && v.trim().length === 0 ? '' : v),
    z.union([z.literal(''), schema]).optional(),
  );
}

export const ShopAddressSchema = z.object({
  addressLine1: z.string().trim().min(2).max(120).optional(),
  addressLine2: z.string().trim().min(1).max(120).optional(),
  city: z.string().trim().min(2).max(60).optional(),
  district: z.string().trim().min(2).max(60).optional(),
  state: z.string().trim().min(2).max(60).optional(),
  pinCode: ShopPinCodeSchema.optional(),
});
export type ShopAddressDto = z.infer<typeof ShopAddressSchema>;

export const UpdateShopAddressSchema = z.object({
  addressLine1: clearableField(z.string().trim().min(2).max(120)),
  addressLine2: clearableField(z.string().trim().min(1).max(120)),
  city: clearableField(z.string().trim().min(2).max(60)),
  district: clearableField(z.string().trim().min(2).max(60)),
  state: clearableField(z.string().trim().min(2).max(60)),
  pinCode: clearableField(ShopPinCodeSchema),
});
export type UpdateShopAddressInput = z.infer<typeof UpdateShopAddressSchema>;

export const ShopLogoDtoSchema = z.object({
  assetId: z.string().min(1),
  mimeType: ShopLogoMimeTypeSchema,
  updatedAt: z.iso.datetime(),
});
export type ShopLogoDto = z.infer<typeof ShopLogoDtoSchema>;

export const ShopProfileDtoSchema = z.object({
  businessOwnerName: z.string().trim().min(2).max(80).optional(),
  contactPhone: ShopPhoneSchema.optional(),
  businessEmail: EmailSchema.optional(),
  whatsappNumber: ShopPhoneSchema.optional(),
  address: ShopAddressSchema.optional(),
});
export type ShopProfileDto = z.infer<typeof ShopProfileDtoSchema>;

export const UpdateShopProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    businessOwnerName: clearableField(z.string().trim().min(2).max(80)),
    contactPhone: clearableField(ShopPhoneSchema),
    businessEmail: clearableField(EmailSchema),
    whatsappNumber: clearableField(ShopPhoneSchema),
    address: UpdateShopAddressSchema.optional(),
  })
  .refine(
    (v) =>
      v.name !== undefined ||
      v.businessOwnerName !== undefined ||
      v.contactPhone !== undefined ||
      v.businessEmail !== undefined ||
      v.whatsappNumber !== undefined ||
      v.address !== undefined,
    { message: 'Provide at least one profile field to update' },
  );
export type UpdateShopProfileInput = z.infer<typeof UpdateShopProfileSchema>;

export const InitShopLogoUploadSchema = z.object({
  originalFilename: z.string().trim().min(1).max(180),
  mimeType: ShopLogoMimeTypeSchema,
  sizeBytes: z.number().int().min(SHOP_LOGO_POLICY.minBytes).max(SHOP_LOGO_POLICY.maxFileSizeBytes),
});
export type InitShopLogoUploadInput = z.infer<typeof InitShopLogoUploadSchema>;

export const InitShopLogoUploadResponseSchema = z.object({
  stagingId: z.string().min(1),
  stagingKey: z.string().min(1),
  uploadUrl: z.url(),
  expiresInSeconds: z.number().int().positive(),
  requiredHeaders: z.record(z.string(), z.string()),
});
export type InitShopLogoUploadResponse = z.infer<typeof InitShopLogoUploadResponseSchema>;

export const CommitShopLogoSchema = z.object({
  stagingId: z.string().trim().min(1).max(64),
  stagingKey: z.string().trim().min(1),
  mimeType: ShopLogoMimeTypeSchema,
  originalFilename: z.string().trim().min(1).max(180),
});
export type CommitShopLogoInput = z.infer<typeof CommitShopLogoSchema>;

export function isAllowedShopLogoMimeType(mimeType: string): mimeType is ShopLogoMimeType {
  return (SHOP_LOGO_POLICY.allowedMimeTypes as readonly string[]).includes(mimeType.toLowerCase());
}

export function extractShopLogoExtension(filename: string): ShopLogoExtension | null {
  const parts = filename.trim().toLowerCase().split('.');
  const ext = parts.length > 1 ? parts[parts.length - 1] : '';
  return (SHOP_LOGO_POLICY.allowedExtensions as readonly string[]).includes(ext ?? '')
    ? (ext as ShopLogoExtension)
    : null;
}

/** Formats non-empty shop address segments cleanly for UI cards and storefront headers. */
export function formatShopAddressSummary(address?: ShopAddressDto): string | null {
  if (!address) return null;
  const parts = [
    address.addressLine1,
    address.addressLine2,
    address.city,
    address.district,
    address.state,
    address.pinCode,
  ].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
  return parts.length > 0 ? parts.join(', ') : null;
}
