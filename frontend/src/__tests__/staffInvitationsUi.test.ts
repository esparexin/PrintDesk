import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { canRegisterOwnedShop, SHOP_ROUTES, type StaffInvitationDto } from '@printdesk/contracts';
import { MemberManager } from '../components/shop/MemberManager';
import { PendingMyInvitesBanner } from '../components/shop/PendingMyInvitesBanner';
import { ShopActivityPanel } from '../components/shop/ShopActivityPanel';
import { ShopSettingsPanel } from '../components/shop/ShopSettingsPanel';
import { ShopWorkspaceView } from '../components/shop/ShopWorkspaceView';
import {
  acceptStaffInvitation,
  createShopInvitation,
  declineStaffInvitation,
  listMyInvitations,
  listShopActivity,
  listShopInvitations,
  revokeShopInvitation,
} from '../lib/api/shops';
import {
  commitAuthSession,
  getAuthSessionSnapshot,
  resetAuthSessionStoreForTests,
  upsertMembershipInSession,
} from '../lib/sessionStore';

const asyncTrue = async () => true;
const noop = () => undefined;

const SAMPLE_INVITE: StaffInvitationDto = {
  id: 'inv_1',
  shopId: 'shop_1',
  shopName: 'Apex Prints',
  shopSlug: 'apex-prints',
  email: 'staff@apex.test',
  role: 'OPERATOR',
  invitedByEmail: 'owner@apex.test',
  status: 'PENDING',
  expiresAt: '2026-12-14T10:00:00.000Z',
  createdAt: '2026-12-13T10:00:00.000Z',
};

function jsonResp(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('Phase 10.3 staff invitations, shop lifecycle, and activity history UI & API', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetAuthSessionStoreForTests();
    vi.restoreAllMocks();
  });

  it('renders invitation acceptance banner, archived shop controls, and activity timeline cleanly', () => {
    const inviteBannerHtml = renderToStaticMarkup(
      createElement(PendingMyInvitesBanner, {
        invitations: [SAMPLE_INVITE],
        urlToken: 'a'.repeat(20),
        busy: false,
        error: null,
        notice: null,
        onAccept: asyncTrue,
        onDecline: asyncTrue,
      }),
    );
    expect(inviteBannerHtml).toContain('Invitation to Apex Prints (OPERATOR)');
    expect(inviteBannerHtml).toContain('Accept invite');
    expect(inviteBannerHtml).toContain('Shop invitation link detected');

    const memberMgrHtml = renderToStaticMarkup(
      createElement(MemberManager, {
        members: [
          {
            memberId: 'm_op',
            userId: 'u_op',
            email: 'op@apex.test',
            name: null,
            role: 'OPERATOR',
            joinedAt: '2026-12-13T09:00:00.000Z',
          },
        ],
        invitations: [SAMPLE_INVITE],
        myRole: 'OWNER',
        busy: false,
        onSendInvite: asyncTrue,
        onRevokeInvite: asyncTrue,
        onUpdateRole: asyncTrue,
        onRemoveMember: async () => undefined,
      }),
    );
    expect(memberMgrHtml).toContain('Send 24h invite');
    expect(memberMgrHtml).toContain('OPERATOR');
    expect(memberMgrHtml).not.toContain('Make OWNER');
    expect(memberMgrHtml).toContain('staff@apex.test');
    expect(memberMgrHtml).toContain('Revoke');

    const archivedSettingsHtml = renderToStaticMarkup(
      createElement(ShopSettingsPanel, {
        shop: {
          id: 'shop_1',
          name: 'Apex Prints',
          slug: 'apex-prints',
          isActive: false,
          archivedAt: '2026-12-13T09:00:00.000Z',
          myRole: 'OWNER',
          members: [],
          createdAt: '2026-12-12T00:00:00.000Z',
        },
        busy: false,
        onSave: async () => undefined,
      }),
    );
    expect(archivedSettingsHtml).toContain('Archived');
    expect(archivedSettingsHtml).toContain('Restore shop');

    const activityHtml = renderToStaticMarkup(
      createElement(ShopActivityPanel, {
        items: [
          {
            id: 'audit:1',
            source: 'AUDIT',
            action: 'SHOP_INVITATION_CREATED',
            summary: 'Sent staff invitation',
            actorEmail: 'owner@apex.test',
            targetType: 'INVITATION',
            targetId: 'inv_1',
            orderNumber: null,
            createdAt: '2026-12-13T10:00:00.000Z',
          },
        ],
        nextCursor: '2026-12-13T10:00:00.000Z::audit:1',
        loading: false,
        loadingMore: false,
        error: null,
        onRefresh: noop,
        onLoadMore: noop,
      }),
    );
    expect(activityHtml).toContain('Sent staff invitation');
    expect(activityHtml).toContain('Load older activity');

    const ownerWorkspaceHtml = renderToStaticMarkup(
      createElement(ShopWorkspaceView, {
        session: {
          authenticated: true,
          user: { id: 'u1', email: 'owner@apex.test', name: 'Owner' },
          activeShopId: 'shop_1',
          memberships: [
            {
              shopId: 'shop_1',
              shopName: 'Apex Prints',
              shopSlug: 'apex-prints',
              shopActive: true,
              role: 'OWNER',
            },
          ],
          csrfToken: 'csrf_1',
        },
        authError: null,
        onSwitchShop: async () => undefined,
      }),
    );
    expect(ownerWorkspaceHtml).not.toContain('Register another shop');
    expect(ownerWorkspaceHtml).not.toContain('active-shop-select');
    expect(canRegisterOwnedShop([{ role: 'OPERATOR' }])).toBe(true);
    expect(canRegisterOwnedShop([{ role: 'OWNER' }])).toBe(false);
  });

  it('calls centralized invitation/activity routes and updates session memberships on accept', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://api.printdesk.test');
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
    commitAuthSession({
      authenticated: true,
      user: { id: 'u2', email: 'staff@apex.test', name: null },
      activeShopId: null,
      memberships: [],
      csrfToken: 'csrf_1',
    });

    const stubs: Array<[unknown, number]> = [
      [SAMPLE_INVITE, 201],
      [{ items: [SAMPLE_INVITE] }, 200],
      [{ items: [] }, 200],
      [{ items: [SAMPLE_INVITE] }, 200],
      [
        {
          membership: {
            shopId: 'shop_1',
            shopName: 'Apex Prints',
            shopSlug: 'apex-prints',
            role: 'OPERATOR',
            shopActive: true,
          },
          activeShopId: 'shop_1',
        },
        200,
      ],
      [{ items: [] }, 200],
      [{ items: [], nextCursor: null }, 200],
    ];
    for (const [body, status] of stubs) fetchMock.mockResolvedValueOnce(jsonResp(body, status));

    await createShopInvitation('shop_1', { email: 'staff@apex.test', role: 'OPERATOR' });
    await listShopInvitations('shop_1');
    await revokeShopInvitation('shop_1', 'inv_1');
    await listMyInvitations();
    const accepted = await acceptStaffInvitation({ invitationId: 'inv_1' });
    upsertMembershipInSession(accepted.membership, accepted.activeShopId);
    expect(getAuthSessionSnapshot().session?.activeShopId).toBe('shop_1');
    expect(getAuthSessionSnapshot().session?.memberships).toHaveLength(1);
    await declineStaffInvitation('inv_2');
    await listShopActivity('shop_1', { limit: 10 });

    expect(fetchMock.mock.calls.map(([u]) => String(u))).toEqual([
      'https://api.printdesk.test/api/v1/shops/shop_1/invitations',
      'https://api.printdesk.test/api/v1/shops/shop_1/invitations',
      'https://api.printdesk.test/api/v1/shops/shop_1/invitations/inv_1',
      `https://api.printdesk.test${SHOP_ROUTES.myInvitations}`,
      `https://api.printdesk.test${SHOP_ROUTES.acceptInvitation}`,
      'https://api.printdesk.test/api/v1/invitations/inv_2/decline',
      'https://api.printdesk.test/api/v1/shops/shop_1/activity?limit=10',
    ]);
  });
});
