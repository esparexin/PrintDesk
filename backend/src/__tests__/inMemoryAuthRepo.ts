import type {
  AuthRepositories,
  OtpRecord,
  SessionRecord,
  UserRecord,
} from '../repositories/interfaces.js';

export interface InMemoryAuthStore {
  authRepos: AuthRepositories;
  users: Map<string, UserRecord>;
  otps: OtpRecord[];
  sessions: Map<string, SessionRecord>;
  audits: Array<{ action: string; shopId?: string | null; actorUserId?: string | null }>;
  nextId: (prefix: string) => string;
}

export function createInMemoryAuthStore(): InMemoryAuthStore {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;
  const users = new Map<string, UserRecord>();
  const otps: OtpRecord[] = [];
  const sessions = new Map<string, SessionRecord>();
  const audits: Array<{ action: string; shopId?: string | null; actorUserId?: string | null }> = [];

  const authRepos: AuthRepositories = {
    async findOrCreateUserByEmail(email) {
      const normalized = email.trim().toLowerCase();
      for (const user of users.values()) {
        if (user.email === normalized) return user;
      }
      const created: UserRecord = {
        id: nextId('user'),
        email: normalized,
        name: null,
        isActive: true,
      };
      users.set(created.id, created);
      return created;
    },

    findUserById: async (userId) => users.get(userId) ?? null,

    async findLatestOtpByEmail(email) {
      const normalized = email.trim().toLowerCase();
      const matching = otps.filter((o) => o.email === normalized);
      return matching.length > 0 ? (matching[matching.length - 1] ?? null) : null;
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
      if (!target) return 0;
      target.attempts += 1;
      return target.attempts;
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
      for (const session of sessions.values()) {
        if (session.tokenHash === tokenHash && session.revokedAt === null) {
          session.revokedAt = now;
        }
      }
    },

    async revokeAllSessionsForUser(userId, now) {
      for (const session of sessions.values()) {
        if (session.userId === userId && session.revokedAt === null) {
          session.revokedAt = now;
        }
      }
    },

    async recordAudit(input) {
      audits.push({ action: input.action, shopId: input.shopId, actorUserId: input.actorUserId });
    },
  };

  return { authRepos, users, otps, sessions, audits, nextId };
}
