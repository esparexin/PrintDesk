import { ADMIN_ROUTES, SHOP_ROUTES } from '@printdesk/contracts';
import type { createApp } from '../app.js';
import { invokeApp } from './httpHelper.js';

type App = ReturnType<typeof createApp>;
type Actor = { cookie: string; csrfToken: string };

export function patchOwnerSubscription(app: App, admin: Actor, ownerUserId: string, body: unknown) {
  return invokeApp(
    app,
    'PATCH',
    ADMIN_ROUTES.ownerSubscription.replace(':ownerUserId', ownerUserId),
    { headers: { cookie: admin.cookie, 'x-csrf-token': admin.csrfToken }, body },
  );
}

export function patchPlan(app: App, admin: Actor, planId: string, body: unknown) {
  return invokeApp(app, 'PATCH', ADMIN_ROUTES.planById.replace(':planId', planId), {
    headers: { cookie: admin.cookie, 'x-csrf-token': admin.csrfToken },
    body,
  });
}

export function postPlanLifecycle(app: App, admin: Actor, route: string, planId: string) {
  return invokeApp(app, 'POST', route.replace(':planId', planId), {
    headers: { cookie: admin.cookie, 'x-csrf-token': admin.csrfToken },
  });
}

export function postOperatorInvite(app: App, owner: Actor, shopId: string, email: string) {
  return invokeApp(app, 'POST', SHOP_ROUTES.invitations.replace(':shopId', shopId), {
    headers: { cookie: owner.cookie, 'x-csrf-token': owner.csrfToken },
    body: { email, role: 'OPERATOR' },
  });
}
