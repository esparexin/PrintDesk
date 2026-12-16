import { createConflictError } from '@printdesk/server-core';
import type {
  AuthRepositories,
  EmailChangeChallengeRecord,
  OtpRecord,
  SessionRecord,
  UserRecord,
} from '../repositories/interfaces.js';

export interface InMemoryAuditEntry {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  shopId?: string | null;
  actorUserId?: string | null;
  actorRole?: string | null;
  orderId?: string | null;
  fileId?: string | null;
  createdAt: Date;
}

export interface InMemoryAuthStore {
  authRepos: AuthRepositories;
  users: Map<string, UserRecord>;
  otps: OtpRecord[];
  emailChanges: EmailChangeChallengeRecord[];
  sessions: Map<string, SessionRecord>;
  audits: InMemoryAuditEntry[];
  nextId: (prefix: string) => string;
}

export function createInMemoryAuthStore(): InMemoryAuthStore {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;
  const users = new Map<string, UserRecord>();
  const otps: OtpRecord[] = [];
  const emailChanges: EmailChangeChallengeRecord[] = [];
  const sessions = new Map<string, SessionRecord>();
  const audits: InMemoryAuditEntry[] = [];

  const revokeSessionsWhere = (pred: (s: SessionRecord) => boolean, now: Date) => {
    let count = 0;
    for (const s of sessions.values()) {
      if (s.revokedAt === null && pred(s)) {
        s.revokedAt = now;
        count += 1;
      }
    }
    return count;
  };

  const findUserNormalized = (email: string): UserRecord | null => {
    const normalized = email.trim().toLowerCase();
    for (const user of users.values()) if (user.email === normalized) return user;
    return null;
  };
  const authRepos: AuthRepositories = {
    async findOrCreateUserByEmail(email) {
      const existing = findUserNormalized(email);
      if (existing) return existing;
      const created: UserRecord = {
        id: nextId('user'),
        email: email.trim().toLowerCase(),
        name: null,
        isActive: true,
      };
      users.set(created.id, created);
      return created;
    },

    findUserById: async (userId) => (users.has(userId) ? { ...users.get(userId)! } : null),
    findUserByEmail: async (email) => {
      const target = findUserNormalized(email);
      return target ? { ...target } : null;
    },

    async updateUserName(userId, name) {
      const target = users.get(userId);
      if (!target) return null;
      target.name = name;
      return { ...target };
    },

    async updateUserEmail(userId, email) {
      const normalized = email.trim().toLowerCase();
      for (const other of users.values()) {
        if (other.id !== userId && other.email === normalized) {
          throw createConflictError('An account with this email already exists');
        }
      }
      const target = users.get(userId);
      if (!target) return null;
      target.email = normalized;
      return { ...target };
    },

    async anonymizeAndDeleteUserAccount(userId, deletedEmail, previousEmail, now) {
      const target = users.get(userId);
      if (!target || !target.isActive) return false;
      Object.assign(target, { isActive: false, name: null, email: deletedEmail });
      delete target.adminRole;
      revokeSessionsWhere((s) => s.userId === userId, now);
      const norm = previousEmail.trim().toLowerCase();
      for (let i = otps.length - 1; i >= 0; i -= 1) if (otps[i]!.email === norm) otps.splice(i, 1);
      for (let i = emailChanges.length - 1; i >= 0; i -= 1)
        if (emailChanges[i]!.userId === userId) emailChanges.splice(i, 1);
      return true;
    },

    async findLatestOtpByEmail(email) {
      const norm = email.trim().toLowerCase();
      return otps.filter((o) => o.email === norm).at(-1) ?? null;
    },

    async createOtp(input) {
      const record: OtpRecord = {
        id: nextId('otp'),
        email: input.email.trim().toLowerCase(),
        codeHash: input.codeHash,
        attempts: 0,
        maxAttempts: input.maxAttempts,
        expiresAt: input.expiresAt,
        consumedAt: null,
        createdAt: new Date(),
      };
      otps.push(record);
      return record;
    },

    async consumeOtpAtomically(id, now) {
      const target = otps.find((o) => o.id === id);
      if (!target || target.consumedAt !== null || target.expiresAt <= now) return false;
      target.consumedAt = now;
      return true;
    },

    async incrementOtpAttempts(id) {
      const target = otps.find((o) => o.id === id);
      return target ? (target.attempts += 1) : 0;
    },

    findLatestEmailChangeByUser: async (userId) =>
      emailChanges.filter((c) => c.userId === userId).at(-1) ?? null,

    async createEmailChangeChallenge(input) {
      const rec: EmailChangeChallengeRecord = {
        id: nextId('echg'),
        ...input,
        attempts: 0,
        consumedAt: null,
        createdAt: new Date(),
      };
      emailChanges.push(rec);
      return rec;
    },

    async incrementEmailChangeAttempts(id) {
      const target = emailChanges.find((c) => c.id === id);
      if (!target) return 0;
      target.attempts += 1;
      return target.attempts;
    },

    async consumeEmailChangeAtomically(id, now) {
      const target = emailChanges.find((c) => c.id === id);
      if (
        !target ||
        target.consumedAt !== null ||
        target.expiresAt <= now ||
        target.attempts >= target.maxAttempts
      ) {
        return false;
      }
      target.consumedAt = now;
      return true;
    },

    async createSession(input) {
      const record: SessionRecord = {
        id: nextId('sess'),
        userId: input.userId,
        tokenHash: input.tokenHash,
        csrfTokenHash: input.csrfTokenHash,
        activeShopId: input.activeShopId,
        expiresAt: input.expiresAt,
        revokedAt: null,
        createdAt: new Date(),
      };
      sessions.set(record.id, record);
      return record;
    },

    async findActiveSessionByTokenHash(tokenHash, now) {
      for (const session of sessions.values()) {
        if (
          session.tokenHash === tokenHash &&
          session.revokedAt === null &&
          session.expiresAt > now
        ) {
          return session;
        }
      }
      return null;
    },

    async updateSessionActiveShop(sessionId, shopId) {
      const session = sessions.get(sessionId);
      if (session) session.activeShopId = shopId;
    },

    async revokeSessionByTokenHash(tokenHash, now) {
      revokeSessionsWhere((s) => s.tokenHash === tokenHash, now);
    },

    async listActiveSessionsForUser(userId, now) {
      return [...sessions.values()]
        .filter((s) => s.userId === userId && s.revokedAt === null && s.expiresAt > now)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    },

    async revokeSessionByIdForUser(userId, sessionId, now) {
      return revokeSessionsWhere((s) => s.id === sessionId && s.userId === userId, now) > 0;
    },

    async revokeOtherSessionsForUser(userId, keepSessionId, now) {
      return revokeSessionsWhere((s) => s.userId === userId && s.id !== keepSessionId, now);
    },

    async revokeAllSessionsForUser(userId, now) {
      revokeSessionsWhere((s) => s.userId === userId, now);
    },

    async recordAudit(input) {
      audits.push({
        id: nextId('audit'),
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId ?? null,
        shopId: input.shopId,
        actorUserId: input.actorUserId,
        actorRole: input.actorRole ?? null,
        orderId: input.orderId ?? null,
        fileId: input.fileId ?? null,
        createdAt: new Date(),
      });
    },
  };
  return { authRepos, users, otps, emailChanges, sessions, audits, nextId };
}
