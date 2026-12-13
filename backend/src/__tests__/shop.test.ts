import { describe, expect, it } from 'vitest';
import { SESSION_POLICY } from '@printdesk/contracts';
import { createTestHarness, inviteAndAcceptMember, signInTestUser } from './authHarness.js';
import { invokeApp } from './httpHelper.js';

describe('phase 03 multi-shop RBAC, slug stability, isolation, and public QR lookup', () => {
  it('enforces slug stability, duplicate protection, role permissions, cross-shop isolation, and public access', async () => {
    const { app, sentOtps, sentInvites, loggedErrors } = createTestHarness();

    const owner = await signInTestUser(app, sentOtps, 'owner@shop.test');
    const createRes = await invokeApp(app, 'POST', '/api/v1/shops', {
      headers: { cookie: owner.cookie, [SESSION_POLICY.csrfHeaderName]: owner.csrfToken },
      body: { name: 'Apex Print Hub', slug: 'apex-print' },
    });
    expect(createRes.status).toBe(201);
    const createdShop = createRes.json<{
      id: string;
      slug: string;
      members: Array<{ memberId: string }>;
    }>();

    const dupSlugRes = await invokeApp(app, 'POST', '/api/v1/shops', {
      headers: { cookie: owner.cookie, [SESSION_POLICY.csrfHeaderName]: owner.csrfToken },
      body: { name: 'Duplicate Hub', slug: 'apex-print' },
    });
    expect(dupSlugRes.status).toBe(409);

    const patchRes = await invokeApp(app, 'PATCH', `/api/v1/shops/${createdShop.id}`, {
      headers: { cookie: owner.cookie, [SESSION_POLICY.csrfHeaderName]: owner.csrfToken },
      body: { name: 'Apex Print Studio' },
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.json<{ name: string; slug: string }>()).toMatchObject({
      name: 'Apex Print Studio',
      slug: 'apex-print',
    });

    const ownerMemberId = createdShop.members[0]?.memberId ?? '';
    const removeLastOwner = await invokeApp(
      app,
      'DELETE',
      `/api/v1/shops/${createdShop.id}/members/${ownerMemberId}`,
      {
        headers: { cookie: owner.cookie, [SESSION_POLICY.csrfHeaderName]: owner.csrfToken },
      },
    );
    expect(removeLastOwner.status).toBe(409);

    const directAddRejected = await invokeApp(
      app,
      'POST',
      `/api/v1/shops/${createdShop.id}/members`,
      {
        headers: { cookie: owner.cookie, [SESSION_POLICY.csrfHeaderName]: owner.csrfToken },
        body: { email: 'staff@shop.test', role: 'OPERATOR' },
      },
    );
    expect(directAddRejected.status).toBe(409);

    const staff = await signInTestUser(app, sentOtps, 'staff@shop.test');
    await inviteAndAcceptMember({
      app,
      sentInvites,
      owner,
      invitee: { ...staff, email: 'staff@shop.test' },
      shopId: createdShop.id,
      role: 'OPERATOR',
    });
    expect(
      (
        await invokeApp(app, 'GET', `/api/v1/shops/${createdShop.id}`, {
          headers: { cookie: staff.cookie },
        })
      ).status,
    ).toBe(200);

    const staffUpdate = await invokeApp(app, 'PATCH', `/api/v1/shops/${createdShop.id}`, {
      headers: { cookie: staff.cookie, [SESSION_POLICY.csrfHeaderName]: staff.csrfToken },
      body: { name: 'Unauthorized Change' },
    });
    expect(staffUpdate.status).toBe(403);

    const outsider = await signInTestUser(app, sentOtps, 'outsider@other.test');
    expect(
      (
        await invokeApp(app, 'GET', `/api/v1/shops/${createdShop.id}`, {
          headers: { cookie: outsider.cookie },
        })
      ).status,
    ).toBe(403);

    const publicRes = await invokeApp(app, 'GET', '/api/v1/public/shops/apex-print');
    expect(publicRes.status).toBe(200);
    const publicBody = publicRes.json<Record<string, unknown>>();
    expect(publicBody).toEqual({ name: 'Apex Print Studio', slug: 'apex-print', isActive: true });
    expect(publicBody).not.toHaveProperty('members');

    expect((await invokeApp(app, 'GET', '/api/v1/public/shops/missing-shop')).status).toBe(404);
    expect(loggedErrors).toEqual([]);
  });

  it('holds additional owned shop registration while allowing OPERATOR staff to register their first owned shop safely', async () => {
    const { app, sentOtps, sentInvites } = createTestHarness();
    const owner = await signInTestUser(app, sentOtps, 'solo-owner@shop.test');
    const ownerHeaders = { cookie: owner.cookie, [SESSION_POLICY.csrfHeaderName]: owner.csrfToken };

    // Concurrent registration attempts from same user allow only one owned shop
    const [firstAttempt, secondAttempt] = await Promise.all([
      invokeApp(app, 'POST', '/api/v1/shops', {
        headers: ownerHeaders,
        body: { name: 'Concurrent One', slug: 'concurrent-one' },
      }),
      invokeApp(app, 'POST', '/api/v1/shops', {
        headers: ownerHeaders,
        body: { name: 'Concurrent Two', slug: 'concurrent-two' },
      }),
    ]);
    const statuses = [firstAttempt.status, secondAttempt.status].sort();
    expect(statuses).toEqual([201, 409]);

    const createdId = (firstAttempt.status === 201 ? firstAttempt : secondAttempt).json<{
      id: string;
    }>().id;

    // Archiving owned shop does not bypass the V1 single-owned-shop hold
    expect(
      (
        await invokeApp(app, 'PATCH', `/api/v1/shops/${createdId}`, {
          headers: ownerHeaders,
          body: { archived: true },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await invokeApp(app, 'POST', '/api/v1/shops', {
          headers: ownerHeaders,
          body: { name: 'Second Owned Shop', slug: 'second-owned' },
        })
      ).status,
    ).toBe(409);
    await invokeApp(app, 'PATCH', `/api/v1/shops/${createdId}`, {
      headers: ownerHeaders,
      body: { archived: false },
    });

    // Existing OPERATOR at another shop remains eligible to register their own first owned shop
    const staff = await signInTestUser(app, sentOtps, 'op-new-owner@shop.test');
    await inviteAndAcceptMember({
      app,
      sentInvites,
      owner,
      invitee: { ...staff, email: 'op-new-owner@shop.test' },
      shopId: createdId,
      role: 'OPERATOR',
    });
    const staffHeaders = { cookie: staff.cookie, [SESSION_POLICY.csrfHeaderName]: staff.csrfToken };
    const staffFirstShop = await invokeApp(app, 'POST', '/api/v1/shops', {
      headers: staffHeaders,
      body: { name: 'Operator Own Shop', slug: 'op-own-shop' },
    });
    expect(staffFirstShop.status).toBe(201);
    expect(
      (
        await invokeApp(app, 'POST', '/api/v1/shops', {
          headers: staffHeaders,
          body: { name: 'Operator Second Shop', slug: 'op-second-shop' },
        })
      ).status,
    ).toBe(409);
  });
});
