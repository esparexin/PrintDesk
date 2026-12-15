import type {
  LegalAgreementAcceptanceRecord,
  LegalAgreementAcceptanceRepository,
  SiteLegalSettingsRecord,
  SiteLegalSettingsRepository,
} from '@printdesk/server-core';
import { createApp } from '../app.js';
import {
  createLegalAgreementService,
  createOperatorOrderService,
  createOrderService,
  createShopService,
  createStaffInvitationService,
} from '../services/index.js';
import { createHarnessAuthService } from './authHarness.js';
import { createInMemoryAuthStore } from './inMemoryAuthRepo.js';
import { createInMemoryInvitationRepo } from './inMemoryInvitationRepo.js';
import { createInMemoryOrderStore } from './inMemoryOrderRepo.js';
import { createInMemoryShopRepo } from './inMemoryShopRepo.js';

export function createInMemorySiteLegalRepo(): SiteLegalSettingsRepository {
  let current: SiteLegalSettingsRecord | null = null;
  return {
    findDefault: async () => (current ? { ...current } : null),
    async upsertDefault(input) {
      const { actorUserId, now, ...fields } = input;
      current = {
        ...fields,
        id: 'site_legal_default',
        publishedAt: fields.published ? (current?.publishedAt ?? now) : null,
        updatedByUserId: actorUserId,
        createdAt: current?.createdAt ?? now,
        updatedAt: now,
      };
      return { ...current };
    },
  };
}

export function createInMemoryLegalAgreementRepo(): LegalAgreementAcceptanceRepository {
  const records: LegalAgreementAcceptanceRecord[] = [];
  let seq = 1;
  return {
    async listByUserScope(userId, shopId) {
      return records
        .filter((r) => r.userId === userId && (r.shopId === shopId || r.shopId === null))
        .map((r) => ({ ...r }));
    },
    async recordAcceptances(inputs) {
      const out: LegalAgreementAcceptanceRecord[] = [];
      for (const item of inputs) {
        const existing = records.find(
          (r) =>
            r.userId === item.userId &&
            r.shopId === item.shopId &&
            r.role === item.role &&
            r.documentKey === item.documentKey &&
            r.version === item.version &&
            r.contentHash === item.contentHash,
        );
        if (existing) {
          out.push({ ...existing });
          continue;
        }
        const created: LegalAgreementAcceptanceRecord = { id: `acc_${seq++}`, ...item };
        records.push(created);
        out.push({ ...created });
      }
      return out;
    },
  };
}

export function createAgreementTestHarness() {
  const authStore = createInMemoryAuthStore();
  const nowMs = Date.UTC(2026, 11, 14, 10, 0, 0);
  const now = () => new Date(nowMs);
  const shopRepos = createInMemoryShopRepo(authStore, now);
  const siteLegalRepos = createInMemorySiteLegalRepo();
  const acceptanceRepos = createInMemoryLegalAgreementRepo();
  const orderStore = createInMemoryOrderStore();
  const sentOtps: Array<{ email: string; code: string }> = [];
  const inviteLinks: string[] = [];

  const authService = createHarnessAuthService({
    repos: authStore.authRepos,
    shopRepos,
    sentOtps,
    getNowMs: () => nowMs,
  });
  const legalAgreementService = createLegalAgreementService({
    siteLegalRepos,
    acceptanceRepos,
    shopRepos,
    authRepos: authStore.authRepos,
    now,
  });
  const shopService = createShopService({
    shopRepos,
    legalAgreementService,
    authRepos: authStore.authRepos,
    now,
  });
  const invitationRepos = createInMemoryInvitationRepo(authStore, shopRepos, () => nowMs);
  const invitationService = createStaffInvitationService({
    shopRepos,
    invitationRepos,
    legalAgreementService,
    authRepos: authStore.authRepos,
    sendInvitationEmail: async ({ inviteUrl }) => {
      inviteLinks.push(inviteUrl);
    },
    tokenSecret: 'test_secret_with_more_than_thirty_two_characters',
    appBaseUrl: 'https://printdesk.palnadu.dev',
    now,
  });
  const orderService = createOrderService({
    shopRepos,
    authRepos: authStore.authRepos,
    orderPersistence: orderStore.persistence,
    storage: null,
    uploadsEnabled: false,
    trackingTokenSecret: 'test_tracking_secret_with_more_than_32_characters',
    now,
  });
  const operatorOrderService = createOperatorOrderService({
    orders: orderStore.persistence.orders,
    storage: null,
    authRepos: authStore.authRepos,
    shopRepos,
    now,
  });

  const app = createApp({
    authService,
    legalAgreementService,
    shopService,
    invitationService,
    orderService,
    operatorOrderService,
  });
  return { app, authStore, sentOtps, inviteLinks, siteLegalRepos, now };
}
