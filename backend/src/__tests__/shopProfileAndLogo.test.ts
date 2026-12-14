import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { SHOP_ROUTES, type PublicShopDto, type ShopDetailDto } from '@printdesk/contracts';
import type { OrderStorageAdapter } from '@printdesk/server-core';
import type { ShopDocument } from '../models/index.js';
import { mapShopDocument } from '../repositories/shopMappers.js';
import { createTestHarness, inviteAndAcceptMember, signInTestUser } from './authHarness.js';
import { MAGIC_HEADERS } from './fileFixtures.js';
import { invokeApp } from './httpHelper.js';

const forShop = (tpl: string, shopId: string) => tpl.replace(':shopId', shopId);

function createMockLogoStorage() {
  const objects = new Map<string, { bytes: Buffer; mimeType: string; eTag: string }>();
  const deletedKeys: string[] = [];
  let seq = 0;

  const adapter = {
    rootPrefix: 'printdesk/test',
    async createBrandingPresignedUpload(input: {
      shopId: string;
      stagingId: string;
      contentType: string;
    }) {
      const key = `printdesk/test/staging/shops/${input.shopId}/branding/${input.stagingId}`;
      return {
        uploadUrl: `https://s3.test/${key}`,
        key,
        expiresInSeconds: 300,
        uploadExpiresAt: new Date(Date.now() + 300_000),
        requiredHeaders: { 'content-type': input.contentType, 'if-none-match': '*' },
      };
    },
    async headBrandingAsset(_shopId: string, key: string) {
      const item = objects.get(key);
      if (!item) return { exists: false, size: null, eTag: null, versionId: null };
      return { exists: true, size: item.bytes.length, eTag: item.eTag, versionId: 'v1' };
    },
    async readBrandingStagingRange(_shopId: string, key: string, start: number, end: number) {
      const item = objects.get(key);
      return item ? new Uint8Array(item.bytes.subarray(start, end + 1)) : new Uint8Array(0);
    },
    async promoteBrandingLogo(input: {
      shopId: string;
      stagingId: string;
      assetId: string;
      contentType: string;
    }) {
      const stg = `printdesk/test/staging/shops/${input.shopId}/branding/${input.stagingId}`;
      const dst = `printdesk/test/shops/${input.shopId}/branding/${input.assetId}`;
      const item = objects.get(stg);
      if (!item) throw new Error('Missing staging');
      objects.set(dst, { bytes: item.bytes, mimeType: input.contentType, eTag: `etag_${++seq}` });
      objects.delete(stg);
      return { key: dst };
    },
    async openBrandingLogoStream(_shopId: string, key: string) {
      const item = objects.get(key);
      if (!item) throw new Error('Missing logo');
      return {
        body: Buffer.from(item.bytes),
        statusCode: 200 as const,
        contentType: item.mimeType,
        contentLength: item.bytes.length,
        contentRange: null,
        acceptRanges: null,
      };
    },
    async deleteBrandingAsset(_shopId: string, key: string) {
      deletedKeys.push(key);
      objects.delete(key);
      return { deletedCount: 1, verifiedEmpty: true };
    },
  } as unknown as OrderStorageAdapter;

  return { adapter, objects, deletedKeys };
}

async function createShopWithOperator(
  h: ReturnType<typeof createTestHarness>,
  prefix: string,
  slug: string,
) {
  const owner = await signInTestUser(h.app, h.sentOtps, `${prefix}-owner@printdesk.test`);
  const op = await signInTestUser(h.app, h.sentOtps, `${prefix}-op@printdesk.test`);
  const res = await invokeApp(h.app, 'POST', SHOP_ROUTES.create, {
    headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
    body: { name: 'Studio Alpha', slug },
  });
  const shopId = res.json<{ id: string }>().id;
  await inviteAndAcceptMember({
    app: h.app,
    sentInvites: h.sentInvites,
    owner,
    invitee: { ...op, email: `${prefix}-op@printdesk.test` },
    shopId,
    role: 'OPERATOR',
  });
  return { owner, op, shopId };
}

describe('Phase 03 Shop Profile, address normalization, and branding logo lifecycle', () => {
  it('updates, clears ($unset), normalizes legacy nulls, and enforces OWNER permissions on Shop Profile', async () => {
    const h = createTestHarness();
    const { owner, op, shopId } = await createShopWithOperator(h, 'prof', 'studio-alpha');

    // OPERATOR forbidden
    const opPatch = await invokeApp(h.app, 'PATCH', forShop(SHOP_ROUTES.profile, shopId), {
      headers: { cookie: op.cookie, 'x-csrf-token': op.csrfToken },
      body: { name: 'Blocked Rename' },
    });
    expect(opPatch.status).toBe(403);

    // OWNER updates profile + address while preserving immutable slug
    const savedRes = await invokeApp(h.app, 'PATCH', forShop(SHOP_ROUTES.profile, shopId), {
      headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
      body: {
        name: 'Studio Alpha Prints',
        businessOwnerName: 'Kiran Rao',
        contactPhone: '+91 98765 43210',
        businessEmail: 'hello@studioalpha.test',
        whatsappNumber: '+91 98765 43210',
        address: {
          addressLine1: '12 MG Road',
          addressLine2: 'Near Clock Tower',
          city: 'Guntur',
          district: 'Guntur',
          state: 'Andhra Pradesh',
          pinCode: '522001',
        },
      },
    });
    expect(savedRes.status).toBe(200);
    const saved = savedRes.json<ShopDetailDto>();
    expect(saved.name).toBe('Studio Alpha Prints');
    expect(saved.slug).toBe('studio-alpha');
    expect(saved.profile?.businessOwnerName).toBe('Kiran Rao');
    expect(saved.profile?.address?.pinCode).toBe('522001');

    // Public storefront omits businessOwnerName while exposing public business contact & address
    const pub = (
      await invokeApp(h.app, 'GET', SHOP_ROUTES.publicBySlug.replace(':shopSlug', 'studio-alpha'))
    ).json<PublicShopDto>();
    expect(pub.name).toBe('Studio Alpha Prints');
    expect(pub.contactPhone).toBe('+91 98765 43210');
    expect(pub.address?.city).toBe('Guntur');
    expect('businessOwnerName' in pub).toBe(false);

    // Clearing optional fields unsets keys rather than storing empty/null
    const cleared = (
      await invokeApp(h.app, 'PATCH', forShop(SHOP_ROUTES.profile, shopId), {
        headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
        body: { businessOwnerName: '', address: { addressLine2: '' } },
      })
    ).json<ShopDetailDto>();
    expect(cleared.profile?.businessOwnerName).toBeUndefined();
    expect(cleared.profile?.address?.addressLine2).toBeUndefined();
    expect(cleared.profile?.address?.city).toBe('Guntur');

    // Repository mapper normalizes legacy null database entries cleanly to omitted undefined
    const mappedLegacy = mapShopDocument({
      _id: new Types.ObjectId(),
      name: 'Legacy Shop',
      slug: 'legacy-shop',
      isActive: true,
      archivedAt: null,
      businessOwnerName: null as unknown as string,
      contactPhone: null as unknown as string,
      address: { addressLine1: 'Line 1', addressLine2: null as unknown as string },
      createdAt: new Date(),
      updatedAt: new Date(),
    } as ShopDocument);
    expect('businessOwnerName' in (mappedLegacy.profile ?? {})).toBe(false);
    expect('addressLine2' in (mappedLegacy.profile?.address ?? {})).toBe(false);
    expect(mappedLegacy.profile?.address?.addressLine1).toBe('Line 1');
  });

  it('validates, promotes, replaces, streams publicly, and deletes shop logos cleanly', async () => {
    const { adapter, objects, deletedKeys } = createMockLogoStorage();
    const h = createTestHarness({ storage: adapter });
    const app = h.app;
    const owner = await signInTestUser(app, h.sentOtps, 'logo-owner@printdesk.test');
    const shopId = (
      await invokeApp(app, 'POST', SHOP_ROUTES.create, {
        headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
        body: { name: 'Logo Shop', slug: 'logo-shop' },
      })
    ).json<{ id: string }>().id;

    async function stageAndCommit(filename: string, bytes: Buffer, eTag: string) {
      const init = (
        await invokeApp(app, 'POST', forShop(SHOP_ROUTES.logoUploadInit, shopId), {
          headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
          body: { originalFilename: filename, mimeType: 'image/png', sizeBytes: bytes.length },
        })
      ).json<{ stagingId: string; stagingKey: string }>();
      objects.set(init.stagingKey, { bytes, mimeType: 'image/png', eTag });
      const res = await invokeApp(app, 'POST', forShop(SHOP_ROUTES.logoCommit, shopId), {
        headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
        body: {
          stagingId: init.stagingId,
          stagingKey: init.stagingKey,
          mimeType: 'image/png',
          originalFilename: filename,
        },
      });
      return { init, res };
    }

    // 1. Reject spoofed bytes and purge staging object
    const bad = await stageAndCommit(
      'bad.png',
      Buffer.from('<svg onload=alert(1)></svg>'),
      'e_bad',
    );
    expect(bad.res.status).toBe(400);
    expect(deletedKeys).toContain(bad.init.stagingKey);

    // 2. Upload valid PNG, replace once (verifying previous asset deleted), stream public, then remove
    const validPng = Buffer.from(MAGIC_HEADERS.png);
    let firstKey = '';
    for (let idx = 0; idx < 2; idx += 1) {
      const committed = (await stageAndCommit('logo.png', validPng, `e_${idx}`)).res;
      expect(committed.status).toBe(200);
      const detail = committed.json<ShopDetailDto>();
      expect(detail.logo?.mimeType).toBe('image/png');
      const assetKey = `printdesk/test/shops/${shopId}/branding/${detail.logo?.assetId}`;
      if (idx === 0) firstKey = assetKey;
    }
    expect(deletedKeys).toContain(firstKey);

    const streamRes = await invokeApp(
      app,
      'GET',
      SHOP_ROUTES.publicLogoBySlug.replace(':shopSlug', 'logo-shop'),
    );
    expect(streamRes.status).toBe(200);
    expect(streamRes.headers['x-content-type-options']).toBe('nosniff');

    const delRes = await invokeApp(app, 'DELETE', forShop(SHOP_ROUTES.logoDelete, shopId), {
      headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
    });
    expect(delRes.status).toBe(200);
    expect(delRes.json<ShopDetailDto>().logo).toBeUndefined();
  });
});
