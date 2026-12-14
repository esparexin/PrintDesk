import { SHOP_ROUTES } from '@printdesk/contracts';
import { createTestHarness, inviteAndAcceptMember, signInTestUser } from './authHarness.js';
import { invokeApp } from './httpHelper.js';

export async function createShopWithOperator(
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
