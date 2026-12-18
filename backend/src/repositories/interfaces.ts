import type {
  AdminRole,
  MembershipSummaryDto,
  ShopActivityItemDto,
  ShopActivityQuery,
  ShopLogoMimeType,
  ShopMemberDto,
  ShopProfileDto,
  UserRole,
} from '@printdesk/contracts';

export interface UserRecord {
  id: string;
  email: string;
  name: string | null;
  isActive: boolean;
  adminRole?: AdminRole | undefined;
}

export interface OtpRecord {
  id: string;
  email: string;
  codeHash: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
}

export interface EmailChangeChallengeRecord {
  id: string;
  userId: string;
  currentEmail: string;
  newEmail: string;
  currentCodeHash: string;
  newCodeHash: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
}

export interface SessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  csrfTokenHash: string;
  activeShopId: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface ShopLogoRecord {
  assetKey: string;
  assetId: string;
  mimeType: ShopLogoMimeType;
  updatedAt: Date;
}

export interface ShopRecord {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  archivedAt: Date | null;
  deletedAt?: Date | undefined;
  profile?: ShopProfileDto | undefined;
  logo?: ShopLogoRecord | undefined;
  createdAt: Date;
}

export interface StaffInvitationRecord {
  id: string;
  shopId: string;
  shopName: string;
  shopSlug: string;
  email: string;
  role: UserRole;
  tokenHash: string;
  invitedByUserId: string;
  invitedByEmail: string | null;
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED';
  expiresAt: Date;
  acceptedAt: Date | null;
  acceptedByUserId: string | null;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface MembershipRecord {
  id: string;
  shopId: string;
  userId: string;
  role: UserRole;
  isActive: boolean;
}

export interface AuditLogInput {
  shopId?: string | null;
  actorUserId?: string | null;
  actorRole?: string | null;
  actorScope?: 'PLATFORM' | 'SHOP' | 'SYSTEM' | null;
  orderId?: string | null;
  fileId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
}
export interface AuthRepositories {
  findOrCreateUserByEmail(email: string): Promise<UserRecord>;
  findUserById(userId: string): Promise<UserRecord | null>;
  findUserByEmail(email: string): Promise<UserRecord | null>;
  updateUserName(userId: string, name: string): Promise<UserRecord | null>;
  updateUserEmail(userId: string, email: string): Promise<UserRecord | null>;
  anonymizeAndDeleteUserAccount(
    userId: string,
    deletedEmail: string,
    previousEmail: string,
    now: Date,
  ): Promise<boolean>;
  findLatestOtpByEmail(email: string): Promise<OtpRecord | null>;
  createOtp(input: {
    email: string;
    codeHash: string;
    maxAttempts: number;
    expiresAt: Date;
  }): Promise<OtpRecord>;
  consumeOtpAtomically(id: string, now: Date): Promise<boolean>;
  incrementOtpAttempts(id: string): Promise<number>;
  findLatestEmailChangeByUser(userId: string): Promise<EmailChangeChallengeRecord | null>;
  createEmailChangeChallenge(input: {
    userId: string;
    currentEmail: string;
    newEmail: string;
    currentCodeHash: string;
    newCodeHash: string;
    maxAttempts: number;
    expiresAt: Date;
  }): Promise<EmailChangeChallengeRecord>;
  incrementEmailChangeAttempts(id: string): Promise<number>;
  consumeEmailChangeAtomically(id: string, now: Date): Promise<boolean>;
  createSession(input: {
    userId: string;
    tokenHash: string;
    csrfTokenHash: string;
    activeShopId: string | null;
    expiresAt: Date;
  }): Promise<SessionRecord>;
  findActiveSessionByTokenHash(tokenHash: string, now: Date): Promise<SessionRecord | null>;
  listActiveSessionsForUser(userId: string, now: Date): Promise<SessionRecord[]>;
  updateSessionActiveShop(sessionId: string, shopId: string | null): Promise<void>;
  revokeSessionByTokenHash(tokenHash: string, now: Date): Promise<void>;
  revokeSessionByIdForUser(userId: string, sessionId: string, now: Date): Promise<boolean>;
  revokeOtherSessionsForUser(userId: string, keepSessionId: string, now: Date): Promise<number>;
  revokeAllSessionsForUser(userId: string, now: Date): Promise<void>;
  recordAudit(input: AuditLogInput): Promise<void>;
}

export interface ShopRepositories {
  createShopWithOwner(input: {
    name: string;
    slug: string;
    ownerUserId: string;
  }): Promise<ShopRecord>;
  findShopById(shopId: string): Promise<ShopRecord | null>;
  findShopBySlug(slug: string): Promise<ShopRecord | null>;
  updateShopById(
    shopId: string,
    patch: { name?: string; isActive?: boolean; archivedAt?: Date | null },
  ): Promise<ShopRecord | null>;
  updateShopProfileById(
    shopId: string,
    patch: { setFields: Record<string, unknown>; unsetFields: string[] },
  ): Promise<ShopRecord | null>;
  updateShopLogoById(shopId: string, logo: ShopLogoRecord | null): Promise<ShopRecord | null>;
  softDeleteShopAtomic(shopId: string, now: Date): Promise<boolean>;
  listMembershipsForUser(userId: string): Promise<MembershipSummaryDto[]>;
  findMembership(shopId: string, userId: string): Promise<MembershipRecord | null>;
  findActiveOwnerUserIdByShopId?(shopId: string): Promise<string | null>;
  listMembersByShopId(shopId: string): Promise<ShopMemberDto[]>;
  findMembershipById(shopId: string, memberId: string): Promise<MembershipRecord | null>;
  upsertMembership(input: {
    shopId: string;
    userId: string;
    role: UserRole;
  }): Promise<MembershipRecord>;
  countActiveOwners(shopId: string): Promise<number>;
  removeMembershipById(shopId: string, memberId: string): Promise<boolean>;
  clearActiveShopOnSessions(userId: string, shopId: string): Promise<void>;
}

export interface StaffInvitationRepositories {
  create(input: {
    shopId: string;
    email: string;
    role: UserRole;
    tokenHash: string;
    invitedByUserId: string;
    expiresAt: Date;
  }): Promise<StaffInvitationRecord>;
  countPendingByShop(shopId: string, now: Date): Promise<number>;
  findPendingByShopAndEmail(
    shopId: string,
    email: string,
    now: Date,
  ): Promise<StaffInvitationRecord | null>;
  findById(invitationId: string): Promise<StaffInvitationRecord | null>;
  findByTokenHash(tokenHash: string): Promise<StaffInvitationRecord | null>;
  listByShop(shopId: string): Promise<StaffInvitationRecord[]>;
  listPendingByEmail(email: string, now: Date): Promise<StaffInvitationRecord[]>;
  consumeAtomically(invitationId: string, userId: string, now: Date): Promise<boolean>;
  revokeById(invitationId: string, now: Date): Promise<boolean>;
  deletePendingById(invitationId: string): Promise<void>;
}

export interface ShopActivityRepositories {
  listShopActivity(
    shopId: string,
    query: ShopActivityQuery,
  ): Promise<{ items: ShopActivityItemDto[]; nextCursor: string | null }>;
}
