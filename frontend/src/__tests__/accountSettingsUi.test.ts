import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTH_ROUTES } from '@printdesk/contracts';
import { AccountDangerZone } from '../components/auth/AccountDangerZone';
import { AccountEmailChangeCard } from '../components/auth/AccountEmailChangeCard';
import { AccountSessionsSection } from '../components/auth/AccountSessionsSection';
import { AccountSettingsPanel } from '../components/auth/AccountSettingsPanel';
import { AppShell } from '../components/ui/AppShell';
import {
  confirmEmailChange,
  deleteUserAccount,
  listActiveSessions,
  requestEmailChange,
  revokeOtherUserSessions,
  revokeUserSession,
  updateAccountProfile,
} from '../lib/api/account';
import { getClientCsrfToken } from '../lib/apiClient';
import {
  commitAuthSession,
  getAuthSessionSnapshot,
  resetAuthSessionStoreForTests,
  updateAuthUserInSession,
} from '../lib/sessionStore';

const asyncFalse = async () => false;

describe('account settings API, session store, and UI states', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://api.printdesk.test');
    resetAuthSessionStoreForTests();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('renders Account & security menu trigger and account panels cleanly', () => {
    const shellHtml = renderToStaticMarkup(
      createElement(AppShell, {
        userEmail: 'owner@printdesk.test',
        onOpenAccount: () => undefined,
        onLogout: () => undefined,
      }),
    );
    expect(shellHtml).toContain('Account &amp; Security');

    const panelHtml = renderToStaticMarkup(
      createElement(AccountSettingsPanel, {
        user: { id: 'user_1', email: 'owner@printdesk.test', name: 'Asha' },
      }),
    );
    expect(panelHtml).toContain('Account &amp; Security');
    expect(panelHtml).toContain('value="Asha"');
    expect(panelHtml).toContain('Send verification codes');
    expect(panelHtml).toContain('Loading active sessions...');

    const step2Html = renderToStaticMarkup(
      createElement(AccountEmailChangeCard, {
        currentEmail: 'owner@printdesk.test',
        busy: false,
        pendingChange: {
          accepted: true,
          newEmail: 'new@printdesk.test',
          expiresInSeconds: 600,
          resendCooldownSeconds: 60,
        },
        fieldErrors: { currentEmailCode: 'Enter the 6-digit code.' },
        onStart: asyncFalse,
        onConfirm: asyncFalse,
        onCancel: () => undefined,
      }),
    );
    expect(step2Html).toContain('Confirm email change');
    expect(step2Html).toContain('new@printdesk.test');
    expect(step2Html).toContain('aria-invalid="true"');
    expect(step2Html).toContain('Enter the 6-digit code.');

    const sessionsHtml = renderToStaticMarkup(
      createElement(AccountSessionsSection, {
        sessions: [
          {
            id: 'sess_1',
            activeShopId: 'shop_1',
            createdAt: '2026-12-12T10:00:00.000Z',
            expiresAt: '2026-12-19T10:00:00.000Z',
            isCurrent: true,
          },
          {
            id: 'sess_2',
            activeShopId: null,
            createdAt: '2026-12-11T10:00:00.000Z',
            expiresAt: '2026-12-18T10:00:00.000Z',
            isCurrent: false,
          },
        ],
        loading: false,
        busy: false,
        onRefresh: () => undefined,
        onRevokeSession: asyncFalse,
        onRevokeOthers: asyncFalse,
      }),
    );
    expect(sessionsHtml).toContain('Current device session');
    expect(sessionsHtml).toContain('Sign out device');
    expect(sessionsHtml).toContain('Sign out other devices');

    const dangerHtml = renderToStaticMarkup(
      createElement(AccountDangerZone, {
        userEmail: 'op@printdesk.test',
        busy: false,
        onDeleteAccount: asyncFalse,
      }),
    );
    expect(dangerHtml).toContain('Delete account');
  });

  it('calls centralized account routes and updates session store CSRF & user state', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);

    commitAuthSession({
      authenticated: true,
      user: { id: 'user_1', email: 'old@printdesk.test', name: null },
      activeShopId: 'shop_1',
      memberships: [],
      csrfToken: 'csrf_1',
    });

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'user_1', email: 'old@printdesk.test', name: 'Kiran' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            accepted: true,
            newEmail: 'new@printdesk.test',
            expiresInSeconds: 600,
            resendCooldownSeconds: 60,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            authenticated: true,
            user: { id: 'user_1', email: 'new@printdesk.test', name: 'Kiran' },
            activeShopId: 'shop_1',
            memberships: [],
            csrfToken: 'csrf_2',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ items: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, revokedCount: 1 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, revokedCount: 2 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ deleted: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );

    const updatedUser = await updateAccountProfile({ name: 'Kiran' });
    updateAuthUserInSession(updatedUser);
    expect(getAuthSessionSnapshot().session?.user?.name).toBe('Kiran');

    const requested = await requestEmailChange({ newEmail: 'new@printdesk.test' });
    expect(requested.newEmail).toBe('new@printdesk.test');

    const rotated = await confirmEmailChange({
      newEmail: 'new@printdesk.test',
      currentEmailCode: '111111',
      newEmailCode: '222222',
    });
    commitAuthSession(rotated);
    expect(getAuthSessionSnapshot().session?.user?.email).toBe('new@printdesk.test');
    expect(getClientCsrfToken()).toBe('csrf_2');

    await listActiveSessions();
    await revokeUserSession('sess_99');
    await revokeOtherUserSessions();
    expect(await deleteUserAccount({ confirmEmail: 'new@printdesk.test' })).toEqual({
      deleted: true,
    });

    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      `https://api.printdesk.test${AUTH_ROUTES.profile}`,
      `https://api.printdesk.test${AUTH_ROUTES.requestEmailChange}`,
      `https://api.printdesk.test${AUTH_ROUTES.confirmEmailChange}`,
      `https://api.printdesk.test${AUTH_ROUTES.sessions}`,
      'https://api.printdesk.test/api/v1/auth/sessions/sess_99',
      `https://api.printdesk.test${AUTH_ROUTES.revokeOtherSessions}`,
      `https://api.printdesk.test${AUTH_ROUTES.deleteAccount}`,
    ]);
  });
});
