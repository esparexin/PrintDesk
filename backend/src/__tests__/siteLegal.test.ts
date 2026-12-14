import {
  SITE_LEGAL_ROUTES,
  UpdateSiteLegalSettingsSchema,
  type AdminSiteLegalDto,
  type PublicSiteLegalDto,
} from '@printdesk/contracts';
import type { SiteLegalSettingsRecord, SiteLegalSettingsRepository } from '@printdesk/server-core';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createSiteLegalService } from '../services/index.js';
import { createHarnessAuthService, signInTestUser } from './authHarness.js';
import { invokeApp } from './httpHelper.js';
import { createInMemoryAuthStore } from './inMemoryAuthRepo.js';
import { createInMemoryShopRepo } from './inMemoryShopRepo.js';

function createInMemorySiteLegalRepo(): SiteLegalSettingsRepository {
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

function setupSiteLegalHarness() {
  const store = createInMemoryAuthStore();
  const nowMs = Date.UTC(2026, 5, 1, 10, 0, 0);
  const now = () => new Date(nowMs);
  const sentOtps: Array<{ email: string; code: string }> = [];
  const shopRepos = createInMemoryShopRepo(store, now);
  const authService = createHarnessAuthService({
    repos: store.authRepos,
    shopRepos,
    sentOtps,
    getNowMs: () => nowMs,
    isSuperAdminEmail: (email) => email.trim().toLowerCase() === 'founder@palnadu.dev',
  });
  const siteLegalService = createSiteLegalService({
    siteLegalRepos: createInMemorySiteLegalRepo(),
    authRepos: store.authRepos,
    now,
  });
  const app = createApp({ authService, siteLegalService });
  return { app, store, sentOtps };
}

function buildSiteLegalPayload(overrides: Record<string, unknown> = {}) {
  const keys = Object.keys(UpdateSiteLegalSettingsSchema.shape).filter((k) => k !== 'published');
  return {
    published: false,
    ...Object.fromEntries(keys.map((k) => [k, null])),
    ...overrides,
  };
}

describe('Phase 10.6B admin-editable site & legal settings API', () => {
  it('enforces Super Admin RBAC/CSRF, hides unpublished drafts publicly, and publishes verified settings', async () => {
    const { app, store, sentOtps } = setupSiteLegalHarness();
    const admin = await signInTestUser(app, sentOtps, 'founder@palnadu.dev');
    const owner = await signInTestUser(app, sentOtps, 'owner@shop.test');

    expect((await invokeApp(app, 'GET', SITE_LEGAL_ROUTES.admin)).status).toBe(401);
    expect(
      (await invokeApp(app, 'GET', SITE_LEGAL_ROUTES.admin, { headers: { cookie: owner.cookie } }))
        .status,
    ).toBe(403);
    expect(
      (
        await invokeApp(app, 'PUT', SITE_LEGAL_ROUTES.admin, {
          headers: { cookie: admin.cookie },
          body: { published: false },
        })
      ).status,
    ).toBe(403);

    const draftSave = await invokeApp(app, 'PUT', SITE_LEGAL_ROUTES.admin, {
      headers: { cookie: admin.cookie, 'x-csrf-token': admin.csrfToken },
      body: buildSiteLegalPayload({
        supportEmail: 'draft-only@printdesk.test',
        entityName: 'Palnadu.dev',
        privacyPolicyBody: 'Unpublished privacy draft',
      }),
    });
    expect(draftSave.status).toBe(200);
    expect(draftSave.json<AdminSiteLegalDto>().published).toBe(false);

    const publicWhileDraft = await invokeApp(app, 'GET', SITE_LEGAL_ROUTES.public);
    expect(publicWhileDraft.status).toBe(200);
    const hiddenPub = publicWhileDraft.json<PublicSiteLegalDto>();
    expect(hiddenPub.published).toBe(false);
    expect(hiddenPub.supportEmail).toBeNull();
    expect(hiddenPub.privacyPolicyBody).toBeNull();

    const invalidPublish = await invokeApp(app, 'PUT', SITE_LEGAL_ROUTES.admin, {
      headers: { cookie: admin.cookie, 'x-csrf-token': admin.csrfToken },
      body: buildSiteLegalPayload({ published: true, entityName: 'Palnadu.dev' }),
    });
    expect(invalidPublish.status).toBe(400);

    const validPublish = await invokeApp(app, 'PUT', SITE_LEGAL_ROUTES.admin, {
      headers: { cookie: admin.cookie, 'x-csrf-token': admin.csrfToken },
      body: buildSiteLegalPayload({
        published: true,
        policyVersion: '2026.12.1',
        supportEmail: 'support@palnadu.example',
        supportPhone: '+91 9000000000',
        supportHours: 'Mon-Sat 10am-6pm IST',
        businessAddress: 'Andhra Pradesh, India',
        entityName: 'Palnadu.dev',
        jurisdiction: 'Andhra Pradesh, India',
        grievanceOfficerName: 'Kalyan',
        grievanceOfficerDesignation: 'Grievance Officer',
        grievanceOfficerEmail: 'grievance@palnadu.example',
        grievanceOfficerPhone: '+91 9000000002',
        gstNote: 'All subscription prices shown in INR.',
        refundPolicy: 'No prorated refunds mid-cycle; renewals extend active periods.',
        privacyPolicyBody: 'Customer uploads auto-expire cleanly from AWS S3.',
        termsBody: 'Operators and customers agree to follow local laws.',
        customerFileProtectionBody: 'Unauthorized copying or screenshotting is prohibited.',
        shopOperatorAgreementBody: 'Shop teams must keep customer files confidential.',
        teluguSummaryBody: 'కస్టమర్ ఫైళ్లు గోప్యంగా ఉంటాయి.',
      }),
    });
    expect(validPublish.status).toBe(200);

    const publicAfter = await invokeApp(app, 'GET', SITE_LEGAL_ROUTES.public);
    expect(publicAfter.status).toBe(200);
    const live = publicAfter.json<PublicSiteLegalDto>();
    expect(live.published).toBe(true);
    expect(live.supportEmail).toBe('support@palnadu.example');
    expect(live.grievanceOfficerEmail).toBe('grievance@palnadu.example');
    expect(live.teluguSummaryBody).toContain('కస్టమర్');
    expect(live.privacyPolicyBody).toContain('AWS S3');
    expect(store.audits.some((a) => a.action === 'ADMIN_SITE_LEGAL_PUBLISHED')).toBe(true);
  });
});
