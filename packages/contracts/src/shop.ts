import { z } from 'zod';
import { EmailSchema, UserRoleSchema } from './auth.js';

export const SHOP_ROUTES = {
  create: '/api/v1/shops',
  listMine: '/api/v1/shops/me',
  detail: '/api/v1/shops/:shopId',
  update: '/api/v1/shops/:shopId',
  members: '/api/v1/shops/:shopId/members',
  member: '/api/v1/shops/:shopId/members/:memberId',
  publicBySlug: '/api/v1/public/shops/:shopSlug',
} as const;

export const SHOP_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const ShopNameSchema = z.string().trim().min(2).max(80);

export const ShopSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(64)
  .regex(SHOP_SLUG_REGEX, 'Slug must use lowercase letters, numbers, and hyphens only');

export const CreateShopSchema = z.object({
  name: ShopNameSchema,
  slug: ShopSlugSchema.optional(),
});
export type CreateShopInput = z.infer<typeof CreateShopSchema>;

export const UpdateShopSchema = z
  .object({
    name: ShopNameSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((val) => val.name !== undefined || val.isActive !== undefined, {
    message: 'At least one shop field must be updated',
  });
export type UpdateShopInput = z.infer<typeof UpdateShopSchema>;

export const AddShopMemberSchema = z.object({
  email: EmailSchema,
  role: UserRoleSchema.default('OPERATOR'),
});
export type AddShopMemberInput = z.infer<typeof AddShopMemberSchema>;

export const ShopMemberDtoSchema = z.object({
  memberId: z.string().min(1),
  userId: z.string().min(1),
  email: EmailSchema,
  name: z.string().min(1).nullable(),
  role: UserRoleSchema,
  joinedAt: z.iso.datetime(),
});
export type ShopMemberDto = z.infer<typeof ShopMemberDtoSchema>;

export const ShopDetailDtoSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  slug: ShopSlugSchema,
  isActive: z.boolean(),
  myRole: UserRoleSchema,
  members: z.array(ShopMemberDtoSchema),
  createdAt: z.iso.datetime(),
});
export type ShopDetailDto = z.infer<typeof ShopDetailDtoSchema>;

export const PublicShopDtoSchema = z.object({
  name: z.string().min(1),
  slug: ShopSlugSchema,
  isActive: z.boolean(),
});
export type PublicShopDto = z.infer<typeof PublicShopDtoSchema>;

/**
 * Builds the canonical permanent customer storefront path for a shop slug.
 */
export function buildPublicShopPath(shopSlug: string): string {
  return `/s/${shopSlug}`;
}

/**
 * Builds the full public storefront URL used in QR codes and shareable links.
 */
export function buildPublicShopUrl(appBaseUrl: string, shopSlug: string): string {
  const normalizedBase = appBaseUrl.replace(/\/+$/, '');
  return `${normalizedBase}${buildPublicShopPath(shopSlug)}`;
}
