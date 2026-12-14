import { describe, expect, it } from 'vitest';
import {
  AUTH_ROUTES,
  SHOP_ROUTES,
  type AuthSessionResponse,
  type DeleteShopResponse,
  type StaffInvitationListResponse,
} from '@printdesk/contracts';
import type { OrderStorageAdapter } from '@printdesk/server-core';
import { createTestHarness, signInTestUser } from './authHarness.js';
import { invokeApp } from './httpHelper.js';
import { createInMemoryOrderStore } from './inMemoryOrderRepo.js';
import { createShopWithOperator } from './shopTestHelper.js';

describe('Phase 05 Danger Zone Delete Shop safeguards and cascade cleanup', () => {
  it('enforces OWNER authz, typed confirm, active-order guard, slug retirement, and cleanup', async () => {
    const orderStore = createInMemoryOrderStore();
    const deletedPrefixes: string[] = [];
    const storage = {
      rootPrefix: 'printdesk/test',
      deleteBrandingPrefix: async (shopId: string) => {
        deletedPrefixes.push(shopId);
      },
    } as unknown as OrderStorageAdapter;

    const h = createTestHarness({ storage, orderPersistence: orderStore.persistence });
    const { owner, op, shopId } = await createShopWithOperator(h, 'del', 'retire-me');
    const invitee = await signInTestUser(h.app, h.sentOtps, 'del-pending@printdesk.test');

    // Create a pending invitation to verify revocation on delete
    await invokeApp(h.app, 'POST', SHOP_ROUTES.invitations.replace(':shopId', shopId), {
      headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
      body: { email: 'del-pending@printdesk.test', role: 'OPERATOR' },
    });

    // Seed an active unexpired RECEIVED order
    const now = new Date(Date.UTC(2026, 5, 1, 10, 0, 0));
    orderStore.orders.push({
      order: {
        id: 'ord_live',
        shopId,
        orderNumber: 'PD-0001',
        customerName: 'Asha',
        printInstructions: '',
        status: 'RECEIVED',
        downloadAuthorized: false,
        downloadConsentUpdatedAt: null,
        retentionHours: 24,
        uploadCompletedAt: now,
        expiresAt: new Date(now.getTime() + 3_600_000),
        storageCleanupStatus: 'NONE',
        createdAt: now,
        trackingTokenHash: 'hash_1',
        uploadSessionId: null,
        updatedAt: now,
      },
      files: [],
    });

    const delRoute = SHOP_ROUTES.delete.replace(':shopId', shopId);

    // OPERATOR forbidden
    const opAttempt = await invokeApp(h.app, 'DELETE', delRoute, {
      headers: { cookie: op.cookie, 'x-csrf-token': op.csrfToken },
      body: { confirmText: 'retire-me' },
    });
    expect(opAttempt.status).toBe(403);

    // Wrong confirmation blocked
    const wrongConfirm = await invokeApp(h.app, 'DELETE', delRoute, {
      headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
      body: { confirmText: 'wrong-slug' },
    });
    expect(wrongConfirm.status).toBe(400);

    // Active unexpired order blocks deletion
    const blockedActive = await invokeApp(h.app, 'DELETE', delRoute, {
      headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
      body: { confirmText: 'retire-me' },
    });
    expect(blockedActive.status).toBe(409);

    // Mark order COLLECTED -> deletion succeeds
    orderStore.orders[0]!.order.status = 'COLLECTED';
    const deleted = await invokeApp(h.app, 'DELETE', delRoute, {
      headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
      body: { confirmText: 'retire-me' },
    });
    expect(deleted.status).toBe(200);
    expect(deleted.json<DeleteShopResponse>()).toEqual({ deleted: true, shopId });

    // Verified cleanup job enqueued and branding prefix purged
    expect(deletedPrefixes).toEqual([shopId]);
    expect(orderStore.cleanupJobs.map((j) => j.orderId)).toContain('ord_live');

    // Public storefront and logo retired (404)
    const pubShop = await invokeApp(
      h.app,
      'GET',
      SHOP_ROUTES.publicBySlug.replace(':shopSlug', 'retire-me'),
    );
    expect(pubShop.status).toBe(404);

    // Sessions and memberships cleared
    const ownerSession = (
      await invokeApp(h.app, 'GET', AUTH_ROUTES.me, { headers: { cookie: owner.cookie } })
    ).json<AuthSessionResponse>();
    expect(ownerSession.memberships).toEqual([]);
    expect(ownerSession.activeShopId).toBeNull();

    // Pending invite revoked
    const pending = (
      await invokeApp(h.app, 'GET', SHOP_ROUTES.myInvitations, {
        headers: { cookie: invitee.cookie },
      })
    ).json<StaffInvitationListResponse>();
    expect(pending.items).toEqual([]);

    // Retired slug cannot be re-claimed by registering a new shop
    const reuseSlug = await invokeApp(h.app, 'POST', SHOP_ROUTES.create, {
      headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
      body: { name: 'Reclaimed', slug: 'retire-me' },
    });
    expect(reuseSlug.status).toBe(409);

    // Trial is preserved (not reset) when owner registers another shop with a new slug
    const subBefore = await h.subscriptionPersistence.subscriptions.findByOwnerUserId(
      owner.session.user!.id,
    );
    const freshShop = await invokeApp(h.app, 'POST', SHOP_ROUTES.create, {
      headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
      body: { name: 'Fresh Print', slug: 'fresh-print' },
    });
    expect(freshShop.status).toBe(201);
    const subAfter = await h.subscriptionPersistence.subscriptions.findByOwnerUserId(
      owner.session.user!.id,
    );
    expect(subAfter?.trialStartedAt.toISOString()).toBe(subBefore?.trialStartedAt.toISOString());
  });
});
