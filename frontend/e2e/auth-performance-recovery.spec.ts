import { AUTH_ROUTES } from '@printdesk/contracts';
import { expect, test } from '@playwright/test';
import { mockAppApiRoutes } from './fixtures';
import { buildFixtureAuthMe } from './mockApiData';

const LOGGED_OUT = {
  authenticated: false,
  user: null,
  activeShopId: null,
  memberships: [],
  csrfToken: null,
  isSuperAdmin: false,
};

async function clickAndDispatchDuplicateSubmit(
  page: import('@playwright/test').Page,
  buttonName: string,
) {
  await page.getByRole('button', { name: buttonName }).click();
  await page
    .locator('form')
    .evaluate((form) =>
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
    );
}

test.describe('P0 auth performance, non-blocking forms, and session recovery', () => {
  test('renders login, register, and admin login immediately while auth/me is slow and recovers concurrently with OTP login', async ({
    page,
  }) => {
    let authMeCount = 0;
    let otpRequestCount = 0;
    let otpVerifyCount = 0;
    let loggedIn = false;

    await mockAppApiRoutes(page);
    await page.route(`**${AUTH_ROUTES.me}`, async (route) => {
      authMeCount += 1;
      if (!loggedIn) {
        await new Promise((r) => setTimeout(r, 2_500));
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(LOGGED_OUT),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(buildFixtureAuthMe()),
      });
    });

    await page.route(`**${AUTH_ROUTES.requestOtp}`, async (route) => {
      otpRequestCount += 1;
      await new Promise((r) => setTimeout(r, 150));
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ accepted: true, expiresInSeconds: 600, resendCooldownSeconds: 60 }),
      });
    });

    await page.route(`**${AUTH_ROUTES.verifyOtp}`, async (route) => {
      otpVerifyCount += 1;
      await new Promise((r) => setTimeout(r, 150));
      const body = route.request().postDataJSON() as { code?: string } | null;
      if (body?.code === '000000') {
        return route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({
            code: 'UNAUTHORIZED',
            message: 'Invalid or expired verification code',
          }),
        });
      }
      loggedIn = true;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(buildFixtureAuthMe()),
      });
    });

    for (const [route, heading] of [
      ['/register', 'Register your print shop free'],
      ['/admin/login', 'Platform Admin sign in'],
      ['/login', 'Operator sign in'],
    ] as const) {
      await page.goto(route);
      await expect(page.getByRole('heading', { name: heading })).toBeVisible({ timeout: 1_500 });
      await expect(page.getByText('Checking active session')).toHaveCount(0);
    }

    // Complete OTP login while slow background /auth/me is still in flight; guard duplicate submit clicks
    await page.getByLabel('Work email').fill('owner@printshop.in');
    await clickAndDispatchDuplicateSubmit(page, 'Send verification code');
    await expect(page.getByLabel('Verification code')).toBeVisible();
    expect(otpRequestCount).toBe(1);

    // Rejected OTP never redirects or sets authenticated state before backend confirmation
    await page.getByLabel('Verification code').fill('000000');
    await page.getByRole('button', { name: 'Verify and continue' }).click();
    await expect(page.getByText('Invalid or expired verification code')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);

    await page.getByLabel('Verification code').fill('123456');
    await clickAndDispatchDuplicateSubmit(page, 'Verify and continue');
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('combobox', { name: 'Active shop workspace' })).toBeVisible();
    expect(otpVerifyCount).toBe(2);
    expect(authMeCount).toBeGreaterThanOrEqual(1);
  });

  test('redirects existing authenticated users, enforces admin access, and supports logout recovery', async ({
    page,
  }) => {
    let authenticated = true;
    await mockAppApiRoutes(page);
    await page.route(`**${AUTH_ROUTES.me}`, async (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(authenticated ? buildFixtureAuthMe() : LOGGED_OUT),
      }),
    );
    await page.route(`**${AUTH_ROUTES.logout}`, async (route) => {
      authenticated = false;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true }),
      });
    });

    await page.goto('/login');
    await expect(page).toHaveURL(/\/dashboard$/);

    // Non-admin user visiting /admin or /admin/login stays blocked cleanly
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Admin access required' })).toBeVisible();

    await page.goto('/admin/login');
    await expect(
      page.getByRole('heading', { name: 'Platform Admin access required' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Sign out to switch account' }).click();
    await expect(page.getByRole('heading', { name: 'Platform Admin sign in' })).toBeVisible();

    // Unauthenticated /dashboard and /admin stay strictly protected
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Sign in required' })).toBeVisible();
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Admin sign in required' })).toBeVisible();
  });

  test('handles 502/503/504 backend errors, offline recovery, and mobile viewport layout cleanly', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await mockAppApiRoutes(page);

    for (const status of [502, 503, 504] as const) {
      await page.route(`**${AUTH_ROUTES.me}`, async (route) =>
        route.fulfill({ status, contentType: 'application/json', body: '{}' }),
      );
      await page.goto('/dashboard');
      await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
      await expect(page.getByText(/Retrying automatically in \d+s/)).toBeVisible();

      await page.goto('/login');
      await expect(page.getByRole('heading', { name: 'Operator sign in' })).toBeVisible({
        timeout: 1_500,
      });
      await expect(page.getByLabel('Work email')).toBeVisible();
    }

    // Recover protected dashboard via Try again and online transition
    let healthy = true;
    await page.route(`**${AUTH_ROUTES.me}`, async (route) => {
      if (!healthy) {
        return route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(buildFixtureAuthMe()),
      });
    });

    healthy = false;
    await page.goto('/dashboard');
    await expect(
      page.getByRole('heading', { name: 'Service temporarily unavailable' }),
    ).toBeVisible();
    healthy = true;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('combobox', { name: 'Active shop workspace' })).toBeVisible();

    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(page.getByRole('status').filter({ hasText: 'offline' })).toBeVisible();

    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(page.getByRole('status').filter({ hasText: 'Connection restored' })).toBeVisible();
  });
});
