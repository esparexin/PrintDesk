import {
  createConflictError,
  type MongoOrderPersistence,
  type UploadSessionRecord,
} from '@printdesk/server-core';

export function createInMemoryUploadRepo(
  sessions: UploadSessionRecord[],
  nextId: () => string,
): MongoOrderPersistence['uploads'] {
  const findOpen = (shopId: string, sessionId: string, now: Date) =>
    sessions.find(
      (s) =>
        s.id === sessionId && s.shopId === shopId && s.status === 'INITIATED' && s.expiresAt > now,
    );

  return {
    async createOrReuseUploadSession(input) {
      const existing = sessions.find(
        (s) => s.shopId === input.shopId && s.idempotencyKey === input.idempotencyKey,
      );
      if (existing) {
        if (existing.requestFingerprint !== input.requestFingerprint) {
          throw createConflictError('Idempotency key was reused with different upload metadata');
        }
        return { session: { ...existing }, reused: true };
      }
      const created: UploadSessionRecord = {
        id: nextId(),
        status: 'INITIATED',
        orderId: null,
        commitIdempotencyKey: null,
        recoveryTokenCiphertext: null,
        completedAt: null,
        createdAt: input.now ?? new Date(),
        ...input,
        downloadAuthorized: Boolean(input.downloadAuthorized),
      };
      sessions.push(created);
      return { session: { ...created }, reused: false };
    },

    async findUploadSessionById(shopId, sessionId) {
      const found = sessions.find((s) => s.id === sessionId && s.shopId === shopId);
      return found ? { ...found } : null;
    },

    async completeUploadSessionAtomically(shopId, sessionId, orderId, now) {
      const found = findOpen(shopId, sessionId, now);
      if (!found) return null;
      Object.assign(found, { status: 'COMPLETED', orderId, completedAt: now });
      return { ...found };
    },

    async beginUploadSessionCommit(shopId, sessionId, key, now, recoveryCiphertext) {
      const found = findOpen(shopId, sessionId, now);
      if (!found) return null;
      found.status = 'COMMITTING';
      found.commitIdempotencyKey = key;
      if (recoveryCiphertext !== undefined) found.recoveryTokenCiphertext = recoveryCiphertext;
      return { ...found };
    },

    async rollbackUploadSessionCommit(shopId, sessionId) {
      const found = sessions.find(
        (s) => s.id === sessionId && s.shopId === shopId && s.status === 'COMMITTING',
      );
      if (!found) return;
      found.status = 'INITIATED';
      found.commitIdempotencyKey = null;
    },

    async finalizeUploadSessionCommit(shopId, sessionId, orderId, recoveryCiphertext, now) {
      const found = sessions.find(
        (s) => s.id === sessionId && s.shopId === shopId && s.status === 'COMMITTING',
      );
      if (!found) return null;
      Object.assign(found, {
        status: 'COMPLETED',
        orderId,
        recoveryTokenCiphertext: recoveryCiphertext,
        completedAt: now,
      });
      return { ...found };
    },

    async countActiveUploadSessionsForShop(shopId, now) {
      return sessions.filter(
        (s) =>
          s.shopId === shopId &&
          (s.status === 'INITIATED' || s.status === 'COMMITTING') &&
          s.expiresAt > now,
      ).length;
    },

    async listExpiredOpenUploadSessions(now, limit) {
      return sessions.filter((s) => s.status === 'INITIATED' && s.expiresAt <= now).slice(0, limit);
    },

    async markUploadSessionStatus(sessionId, status) {
      const found = sessions.find((s) => s.id === sessionId);
      if (found) found.status = status;
    },
  };
}
