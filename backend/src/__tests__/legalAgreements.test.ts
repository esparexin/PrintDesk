import {
  LEGAL_AGREEMENT_ROUTES,
  ORDER_ROUTES,
  SHOP_ROUTES,
  type LegalAgreementStatusResponse,
  type ShopDetailDto,
} from '@printdesk/contracts';
import { describe, expect, it } from 'vitest';
import { signInTestUser } from './authHarness.js';
import { invokeApp } from './httpHelper.js';
import { createAgreementTestHarness } from './inMemoryLegalRepo.js';

function toAcceptDocs(status: LegalAgreementStatusResponse) {
  return status.requiredDocuments.map((d) => ({
    key: d.key,
    version: d.version,
    contentHash: d.contentHash,
  }));
}

async function listOrdersStatus(
  app: Parameters<typeof invokeApp>[0],
  cookie: string,
  shopId: string,
) {
  const res = await invokeApp(app, 'GET', ORDER_ROUTES.listOrders.replace(':shopId', shopId), {
    headers: { cookie },
  });
  return res.status;
}

describe('Phase 02 centralized agreement acceptance, versioning, and order access enforcement', () => {
  it('blocks shop creation, staff acceptance, and order access until current versioned agreements are accepted and enforces reacceptance on updates', async () => {
    const { app, authStore, sentOtps, inviteLinks, siteLegalRepos, now } =
      createAgreementTestHarness();
    const owner = await signInTestUser(app, sentOtps, 'owner@shop.test');
    const staff = await signInTestUser(app, sentOtps, 'staff@shop.test');

    // Shop creation fails without explicit acceptance
    const blockedCreate = await invokeApp(app, 'POST', SHOP_ROUTES.create, {
      headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
      body: { name: 'Alpha Prints', slug: 'alpha-prints' },
    });
    expect(blockedCreate.status).toBe(403);

    const ownerStatusRes = await invokeApp(
      app,
      'GET',
      `${LEGAL_AGREEMENT_ROUTES.status}?role=OWNER`,
      { headers: { cookie: owner.cookie } },
    );
    expect(ownerStatusRes.status).toBe(200);
    const ownerStatus = ownerStatusRes.json<LegalAgreementStatusResponse>();
    expect(ownerStatus.requiresAcceptance).toBe(true);
    expect(ownerStatus.requiredDocuments.map((d) => d.key)).toEqual([
      'TERMS_AND_PRIVACY',
      'SHOP_OWNER_AGREEMENT',
    ]);

    const createdShopRes = await invokeApp(app, 'POST', SHOP_ROUTES.create, {
      headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
      body: {
        name: 'Alpha Prints',
        slug: 'alpha-prints',
        acceptedAgreements: toAcceptDocs(ownerStatus),
      },
    });
    expect(createdShopRes.status).toBe(201);
    const shop = createdShopRes.json<ShopDetailDto>();
    expect(await listOrdersStatus(app, owner.cookie, shop.id)).toBe(200);

    const inviteRes = await invokeApp(
      app,
      'POST',
      SHOP_ROUTES.invitations.replace(':shopId', shop.id),
      {
        headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
        body: { email: 'staff@shop.test', role: 'OPERATOR' },
      },
    );
    expect(inviteRes.status).toBe(201);
    const token = decodeURIComponent(inviteLinks[0]!.split('invite=')[1]!);

    const blockedInvite = await invokeApp(app, 'POST', SHOP_ROUTES.acceptInvitation, {
      headers: { cookie: staff.cookie, 'x-csrf-token': staff.csrfToken },
      body: { token },
    });
    expect(blockedInvite.status).toBe(403);

    const staffStatus = (
      await invokeApp(app, 'GET', `${LEGAL_AGREEMENT_ROUTES.status}?role=OPERATOR`, {
        headers: { cookie: staff.cookie },
      })
    ).json<LegalAgreementStatusResponse>();

    const staffAccept = await invokeApp(app, 'POST', SHOP_ROUTES.acceptInvitation, {
      headers: { cookie: staff.cookie, 'x-csrf-token': staff.csrfToken },
      body: { token, acceptedAgreements: toAcceptDocs(staffStatus) },
    });
    expect(staffAccept.status).toBe(200);
    expect(await listOrdersStatus(app, staff.cookie, shop.id)).toBe(200);

    // Material policy update invalidates old acceptances and forces reacceptance
    await siteLegalRepos.upsertDefault({
      actorUserId: owner.session.user!.id,
      now: now(),
      published: true,
      policyVersion: '2026.12.2',
      supportEmail: 'support@palnadu.example',
      supportPhone: null,
      supportHours: null,
      businessAddress: null,
      entityName: 'Palnadu.dev',
      jurisdiction: 'Andhra Pradesh, India',
      grievanceOfficerName: 'Kalyan',
      grievanceOfficerDesignation: null,
      grievanceOfficerEmail: 'grievance@palnadu.example',
      grievanceOfficerPhone: null,
      gstNote: null,
      refundPolicy: null,
      privacyPolicyBody: 'Updated privacy terms v2',
      termsBody: 'Updated terms v2',
      customerFileProtectionBody: 'Updated file protection v2',
      shopOperatorAgreementBody: 'Updated confidentiality agreement v2',
      teluguSummaryBody: null,
    });

    expect(await listOrdersStatus(app, staff.cookie, shop.id)).toBe(403);

    const updatedStaffStatus = (
      await invokeApp(
        app,
        'GET',
        `${LEGAL_AGREEMENT_ROUTES.status}?shopId=${encodeURIComponent(shop.id)}`,
        { headers: { cookie: staff.cookie } },
      )
    ).json<LegalAgreementStatusResponse>();
    expect(updatedStaffStatus.requiresAcceptance).toBe(true);
    expect(updatedStaffStatus.requiredDocuments[0]?.version).toBe('2026.12.2');

    const postAccept = (docs: ReturnType<typeof toAcceptDocs>) =>
      invokeApp(app, 'POST', LEGAL_AGREEMENT_ROUTES.accept, {
        headers: { cookie: staff.cookie, 'x-csrf-token': staff.csrfToken },
        body: { shopId: shop.id, role: 'OPERATOR', documents: docs },
      });

    expect((await postAccept(toAcceptDocs(staffStatus))).status).toBe(409);

    const reacceptRes = await postAccept(toAcceptDocs(updatedStaffStatus));
    expect(reacceptRes.status).toBe(200);
    expect(reacceptRes.json<LegalAgreementStatusResponse>().requiresAcceptance).toBe(false);
    expect(await listOrdersStatus(app, staff.cookie, shop.id)).toBe(200);
    expect(authStore.audits.some((a) => a.action === 'LEGAL_AGREEMENT_ACCEPTED')).toBe(true);
  });
});
