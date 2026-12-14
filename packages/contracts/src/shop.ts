import { z } from 'zod';
import {
  BillingCycleSchema,
  PlanLimitSchema,
  SubscriptionStatusSchema,
} from './adminSubscriptions.js';
import { EmailSchema, MembershipSummaryDtoSchema, UserRoleSchema, type UserRole } from './auth.js';
import {
  ShopAddressSchema,
  ShopLogoDtoSchema,
  ShopPhoneSchema,
  ShopProfileDtoSchema,
} from './shopProfile.js';

export const V1_SHOP_POLICY = {
  maxOwnedShopsPerUser: 1,
  allowAdditionalOwnersPerShop: false,
  additionalStaffRole: 'OPERATOR' as const,
} as const;

export const STAFF_INVITATION_POLICY = {
  expiryHours: 24,
  maxPendingPerShop: 25,
} as const;

export const INVITATION_STATUSES = ['PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED'] as const;
export type InvitationStatus = (typeof INVITATION_STATUSES)[number];

export const SHOP_ROUTES = {
  create: '/api/v1/shops',
  listMine: '/api/v1/shops/me',
  detail: '/api/v1/shops/:shopId',
  update: '/api/v1/shops/:shopId',
  profile: '/api/v1/shops/:shopId/profile',
  logoUploadInit: '/api/v1/shops/:shopId/logo/init',
  logoCommit: '/api/v1/shops/:shopId/logo',
  logoDelete: '/api/v1/shops/:shopId/logo',
  members: '/api/v1/shops/:shopId/members',
  member: '/api/v1/shops/:shopId/members/:memberId',
  invitations: '/api/v1/shops/:shopId/invitations',
  invitation: '/api/v1/shops/:shopId/invitations/:invitationId',
  myInvitations: '/api/v1/invitations/mine',
  acceptInvitation: '/api/v1/invitations/accept',
  declineInvitation: '/api/v1/invitations/:invitationId/decline',
  activity: '/api/v1/shops/:shopId/activity',
  publicBySlug: '/api/v1/public/shops/:shopSlug',
  publicLogoBySlug: '/api/v1/public/shops/:shopSlug/logo',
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
    archived: z.boolean().optional(),
  })
  .refine(
    (val) => val.name !== undefined || val.isActive !== undefined || val.archived !== undefined,
    { message: 'At least one shop field must be updated' },
  );
export type UpdateShopInput = z.infer<typeof UpdateShopSchema>;

export const AddShopMemberSchema = z.object({
  email: EmailSchema,
  role: UserRoleSchema.default('OPERATOR'),
});
export type AddShopMemberInput = z.infer<typeof AddShopMemberSchema>;

export const AcceptStaffInvitationSchema = z
  .object({
    token: z.string().trim().min(16).max(256).optional(),
    invitationId: z.string().trim().min(1).max(64).optional(),
  })
  .refine((val) => Boolean(val.token) !== Boolean(val.invitationId), {
    message: 'Provide either an invitation token or invitation ID',
  });
export type AcceptStaffInvitationInput = z.infer<typeof AcceptStaffInvitationSchema>;

export const ShopMemberDtoSchema = z.object({
  memberId: z.string().min(1),
  userId: z.string().min(1),
  email: EmailSchema,
  name: z.string().min(1).nullable(),
  role: UserRoleSchema,
  joinedAt: z.iso.datetime(),
});
export type ShopMemberDto = z.infer<typeof ShopMemberDtoSchema>;

export const ShopSubscriptionSummaryDtoSchema = z.object({
  planName: z.string().min(1),
  status: SubscriptionStatusSchema,
  billingCycle: BillingCycleSchema,
  maxStaffPerOwner: PlanLimitSchema,
  trialEndsAt: z.iso.datetime(),
  currentPeriodEnd: z.iso.datetime().nullable(),
  acceptingOrders: z.boolean(),
});
export type ShopSubscriptionSummaryDto = z.infer<typeof ShopSubscriptionSummaryDtoSchema>;

export const ShopDetailDtoSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  slug: ShopSlugSchema,
  isActive: z.boolean(),
  archivedAt: z.iso.datetime().nullable(),
  myRole: UserRoleSchema,
  members: z.array(ShopMemberDtoSchema),
  subscription: ShopSubscriptionSummaryDtoSchema.optional(),
  profile: ShopProfileDtoSchema.optional(),
  logo: ShopLogoDtoSchema.optional(),
  createdAt: z.iso.datetime(),
});
export type ShopDetailDto = z.infer<typeof ShopDetailDtoSchema>;

export const StaffInvitationDtoSchema = z.object({
  id: z.string().min(1),
  shopId: z.string().min(1),
  shopName: z.string().min(1),
  shopSlug: ShopSlugSchema,
  email: EmailSchema,
  role: UserRoleSchema,
  invitedByEmail: EmailSchema.nullable(),
  status: z.enum(INVITATION_STATUSES),
  expiresAt: z.iso.datetime(),
  createdAt: z.iso.datetime(),
});
export type StaffInvitationDto = z.infer<typeof StaffInvitationDtoSchema>;

export const StaffInvitationListResponseSchema = z.object({
  items: z.array(StaffInvitationDtoSchema),
});
export type StaffInvitationListResponse = z.infer<typeof StaffInvitationListResponseSchema>;

export const AcceptInvitationResponseSchema = z.object({
  membership: MembershipSummaryDtoSchema,
  activeShopId: z.string().min(1),
});
export type AcceptInvitationResponse = z.infer<typeof AcceptInvitationResponseSchema>;

export const ShopActivityQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(25),
  cursor: z.string().trim().min(1).max(160).optional(),
});
export type ShopActivityQuery = z.infer<typeof ShopActivityQuerySchema>;

export const ShopActivitySourceSchema = z.enum(['AUDIT', 'ORDER']);
export type ShopActivitySource = z.infer<typeof ShopActivitySourceSchema>;

export const ShopActivityItemDtoSchema = z.object({
  id: z.string().min(1),
  source: ShopActivitySourceSchema,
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

export const PublicShopDtoSchema = z.object({
  name: z.string().min(1),
  slug: ShopSlugSchema,
  isActive: z.boolean(),
  acceptingOrders: z.boolean().optional(),
  logo: ShopLogoDtoSchema.optional(),
  contactPhone: ShopPhoneSchema.optional(),
  whatsappNumber: ShopPhoneSchema.optional(),
  businessEmail: EmailSchema.optional(),
  address: ShopAddressSchema.optional(),
});
export type PublicShopDto = z.infer<typeof PublicShopDtoSchema>;

/**
 * Builds the canonical permanent customer storefront path for a shop slug.
 */
export function buildPublicShopPath(shopSlug: string): string {
  return `/s/${shopSlug}`;
}

/** Builds the canonical public shop logo endpoint path with optional version cache-buster. */
export function buildPublicShopLogoPath(shopSlug: string, assetId?: string): string {
  const base = `/api/v1/public/shops/${encodeURIComponent(shopSlug)}/logo`;
  return assetId ? `${base}?v=${encodeURIComponent(assetId)}` : base;
}

/**
 * Builds the full public storefront URL used in QR codes and shareable links.
 */
export function buildPublicShopUrl(appBaseUrl: string, shopSlug: string): string {
  const normalizedBase = appBaseUrl.replace(/\/+$/, '');
  return `${normalizedBase}${buildPublicShopPath(shopSlug)}`;
}

/** Counts active OWNER memberships held by a user across shops. */
export function countOwnedShops(memberships: ReadonlyArray<{ role: UserRole }>): number {
  return memberships.filter((membership) => membership.role === 'OWNER').length;
}

/** Returns true only when the user owns zero shops under V1 single-shop-per-owner policy (OPERATOR memberships remain eligible). */
export function canRegisterOwnedShop(memberships: ReadonlyArray<{ role: UserRole }>): boolean {
  return countOwnedShops(memberships) < V1_SHOP_POLICY.maxOwnedShopsPerUser;
}

/** Returns true when a role is permitted for new staff invitations or member promotions in V1. */
export function canInviteOrPromoteRole(role: UserRole): boolean {
  return role === V1_SHOP_POLICY.additionalStaffRole || V1_SHOP_POLICY.allowAdditionalOwnersPerShop;
}
