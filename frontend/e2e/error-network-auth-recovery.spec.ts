import { SHOP_ROUTES } from '@printdesk/contracts';
import { expect, test } from '@playwright/test';
import { mockAppApiRoutes } from './fixtures';

test.describe('Option C error recovery, offline detection, and cross-tab auth sync', () => {
  test('shows offline warning and connection-restored recovery banner on network changes', async ({
    page,
    context,
  }) => {
    await page.goto('/');
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(
      page.getByText(
        'You appear to be offline. Requests will resume once your connection is restored.',
      ),
    ).toBeVisible();

    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(page.getByText('Connection restored.')).toBeVisible();
    await page.getByRole('button', { name: 'Dismiss' }).click();
    await expect(page.getByText('Connection restored.')).toHaveCount(0);
  });

  test('recovers transparently from a single 503 and renders tailored 410 expired screen', async ({
    page,
  }) => {
    let calls = 0;
    await page.route(
      `**${SHOP_ROUTES.publicBySlug.replace(':shopSlug', 'retry-shop')}`,
      async (route) => {
        calls += 1;
        if (calls === 1) {
          return route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({ code: 'SERVICE_UNAVAILABLE', message: 'Starting up' }),
          });
        }
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ name: 'Recovered Shop', slug: 'retry-shop', isActive: true }),
        });
      },
    );

    await page.goto('/s/retry-shop');
    await expect(page.getByRole('heading', { name: 'Recovered Shop' })).toBeVisible();

    await page.route(`**/api/v1/public/orders/expired-tok`, async (route) =>
      route.fulfill({
        status: 410,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'EXPIRED', message: 'Order link expired.' }),
      }),
    );
    await page.goto('/track/expired-tok');
    await expect(page.getByRole('heading', { name: 'Link or session expired' })).toBeVisible();
    await expect(page.getByText('HTTP 410')).toBeVisible();
  });

  test('displays signed-out session notice when another tab broadcasts sign-out', async ({
    page,
  }) => {
    await mockAppApiRoutes(page);
    await page.goto('/dashboard');
    await expect(page.getByRole('navigation', { name: 'Workspace menu' })).toBeVisible();

    await page.evaluate(() => {
      const ch = new BroadcastChannel('printdesk_auth_sync');
      ch.postMessage({ kind: 'SIGNED_OUT', senderId: 'other-tab' });
      ch.close();
    });

    await expect(page.getByRole('heading', { name: 'Sign in required' })).toBeVisible();
    await expect(page.getByText('Signed out in another tab. Please sign in again.')).toBeVisible();
  });
});
