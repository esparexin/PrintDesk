import { z } from 'zod';
import { PlatformAccessDtoSchema } from './platformPermissions.js';

export const USER_ROLES = ['OWNER', 'OPERATOR'] as const;
export const UserRoleSchema = z.enum(USER_ROLES);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const ADMIN_ROLES = ['SUPER_ADMIN', 'SUPPORT_ADMIN', 'BILLING_ADMIN', 'AUDITOR'] as const;
export const AdminRoleSchema = z.enum(ADMIN_ROLES);
export type AdminRole = z.infer<typeof AdminRoleSchema>;

export const OTP_POLICY = {
  length: 6,
  expiryMinutes: 10,
  maxAttempts: 5,
  resendCooldownSeconds: 60,
} as const;

export const SESSION_POLICY = {
  ttlDays: 7,
  cookieName: 'printdesk_session',
  csrfHeaderName: 'x-csrf-token',
} as const;

export const AUTH_ROUTES = {
  requestOtp: '/api/v1/auth/otp/request',
  verifyOtp: '/api/v1/auth/otp/verify',
  logout: '/api/v1/auth/logout',
  me: '/api/v1/auth/me',
  selectShop: '/api/v1/auth/session/shop',
  profile: '/api/v1/auth/profile',
  requestEmailChange: '/api/v1/auth/email-change/request',
  confirmEmailChange: '/api/v1/auth/email-change/confirm',
  sessions: '/api/v1/auth/sessions',
  sessionById: '/api/v1/auth/sessions/:sessionId',
  revokeOtherSessions: '/api/v1/auth/sessions/revoke-others',
  deleteAccount: '/api/v1/auth/account',
} as const;

export const EmailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

export const OtpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'OTP must be a 6-digit code');

export const RequestOtpSchema = z.object({
  email: EmailSchema,
});
export type RequestOtpInput = z.infer<typeof RequestOtpSchema>;

export const RequestOtpResponseSchema = z.object({
  accepted: z.literal(true),
  expiresInSeconds: z.number().int().positive(),
  resendCooldownSeconds: z.number().int().positive(),
});
export type RequestOtpResponse = z.infer<typeof RequestOtpResponseSchema>;

export const VerifyOtpSchema = z.object({
  email: EmailSchema,
  code: OtpCodeSchema,
});
export type VerifyOtpInput = z.infer<typeof VerifyOtpSchema>;

export const AuthUserDtoSchema = z.object({
  id: z.string().min(1),
  email: EmailSchema,
  name: z.string().min(1).nullable(),
});
export type AuthUserDto = z.infer<typeof AuthUserDtoSchema>;

export const MembershipSummaryDtoSchema = z.object({
  shopId: z.string().min(1),
  shopName: z.string().min(1),
  shopSlug: z.string().min(1),
  shopActive: z.boolean(),
  role: UserRoleSchema,
});
export type MembershipSummaryDto = z.infer<typeof MembershipSummaryDtoSchema>;
export const MembershipListSchema = MembershipSummaryDtoSchema.array();

export const AuthSessionResponseSchema = z.object({
  authenticated: z.boolean(),
  user: AuthUserDtoSchema.nullable(),
  isSuperAdmin: z.boolean().optional(),
  adminRole: AdminRoleSchema.optional(),
  platformAccess: PlatformAccessDtoSchema.optional(),
  activeShopId: z.string().min(1).nullable(),
  memberships: z.array(MembershipSummaryDtoSchema),
  csrfToken: z.string().min(1).nullable(),
});
export type AuthSessionResponse = z.infer<typeof AuthSessionResponseSchema>;

export const SelectShopSchema = z.object({
  shopId: z.string().trim().min(1),
});
export type SelectShopInput = z.infer<typeof SelectShopSchema>;

export const UserDisplayNameSchema = z
  .string()
  .trim()
  .min(1, 'Please enter your name.')
  .max(80, 'Name must be 80 characters or fewer.');

export const UpdateProfileSchema = z.object({
  name: UserDisplayNameSchema,
});
export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;

export const RequestEmailChangeSchema = z.object({
  newEmail: EmailSchema,
});
export type RequestEmailChangeInput = z.infer<typeof RequestEmailChangeSchema>;

export const RequestEmailChangeResponseSchema = z.object({
  accepted: z.literal(true),
  newEmail: EmailSchema,
  expiresInSeconds: z.number().int().positive(),
  resendCooldownSeconds: z.number().int().positive(),
});
export type RequestEmailChangeResponse = z.infer<typeof RequestEmailChangeResponseSchema>;

export const ConfirmEmailChangeSchema = z.object({
  newEmail: EmailSchema,
  currentEmailCode: OtpCodeSchema,
  newEmailCode: OtpCodeSchema,
});
export type ConfirmEmailChangeInput = z.infer<typeof ConfirmEmailChangeSchema>;

export const SessionSummaryDtoSchema = z.object({
  id: z.string().min(1),
  activeShopId: z.string().min(1).nullable(),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  isCurrent: z.boolean(),
});
export type SessionSummaryDto = z.infer<typeof SessionSummaryDtoSchema>;

export const SessionListResponseSchema = z.object({
  items: z.array(SessionSummaryDtoSchema),
});
export type SessionListResponse = z.infer<typeof SessionListResponseSchema>;

export const RevokeSessionsResponseSchema = z.object({
  ok: z.literal(true),
  revokedCount: z.number().int().nonnegative(),
});
export type RevokeSessionsResponse = z.infer<typeof RevokeSessionsResponseSchema>;

export const LogoutResponseSchema = z.object({
  ok: z.literal(true),
});
export type LogoutResponse = z.infer<typeof LogoutResponseSchema>;

export const DeleteAccountSchema = z.object({
  confirmEmail: EmailSchema,
});
export type DeleteAccountInput = z.infer<typeof DeleteAccountSchema>;

export const DeleteAccountResponseSchema = z.object({
  deleted: z.literal(true),
});
export type DeleteAccountResponse = z.infer<typeof DeleteAccountResponseSchema>;
