import type { MembershipSummaryDto, ShopMemberDto, UserRole } from '@printdesk/contracts';

export interface UserRecord {
  id: string;
  email: string;
  name: string | null;
  isActive: boolean;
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

export interface SessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  csrfTokenHash: string;
  activeShopId: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface ShopRecord {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  createdAt: Date;
}

export interface MembershipRecord {
  id: string;
  shopId: string;
  userId: string;
  role: UserRole;
  isActive: boolean;
}

export interface AuthRepositories {
  findOrCreateUserByEmail(email: string): Promise<UserRecord>;
  findUserById(userId: string): Promise<UserRecord | null>;
  findLatestOtpByEmail(email: string): Promise<OtpRecord | null>;
  createOtp(input: {
    email: string;
    codeHash: string;
    maxAttempts: number;
    expiresAt: Date;
  }): Promise<OtpRecord>;
  consumeOtpAtomically(id: string, now: Date): Promise<boolean>;
  incrementOtpAttempts(id: string): Promise<number>;
  createSession(input: {
    userId: string;
    tokenHash: string;
    csrfTokenHash: string;
    activeShopId: string | null;
    expiresAt: Date;
  }): Promise<SessionRecord>;
  findActiveSessionByTokenHash(tokenHash: string, now: Date): Promise<SessionRecord | null>;
  updateSessionActiveShop(sessionId: string, shopId: string | null): Promise<void>;
  revokeSessionByTokenHash(tokenHash: string, now: Date): Promise<void>;
  revokeAllSessionsForUser(userId: string, now: Date): Promise<void>;
  recordAudit(input: {
    shopId?: string | null;
    actorUserId?: string | null;
    action: string;
    targetType: string;
    targetId?: string | null;
  }): Promise<void>;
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
    patch: { name?: string; isActive?: boolean },
  ): Promise<ShopRecord | null>;
  listMembershipsForUser(userId: string): Promise<MembershipSummaryDto[]>;
  findMembership(shopId: string, userId: string): Promise<MembershipRecord | null>;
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
