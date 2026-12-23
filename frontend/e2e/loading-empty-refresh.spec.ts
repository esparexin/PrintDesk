import { ORDER_ROUTES } from '@printdesk/contracts';
import { expect, test } from '@playwright/test';
import { mockAppApiRoutes } from './fixtures';
import { buildFixtureOrderData } from './mockApiData';

test.describe('Option D skeleton loaders, empty filter recovery, and refresh preservation', () => {
  test('preserves loaded tracking order on failed refresh and surfaces inline retry banner', async ({
    page,
  }) => {
    let failRefresh = false;
    await page.route(
      `**${ORDER_ROUTES.trackOrder.replace(':trackingToken', 'preserve-tok')}`,
      async (route) => {
        if (failRefresh) {
          return route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ code: 'INTERNAL_ERROR', message: 'Temporary refresh error.' }),
          });
        }
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            shopName: 'Demo Print Counter',
            shopSlug: 'demo-shop',
            orderNumber: 'PD-4001',
            status: 'RECEIVED',
            downloadAuthorized: false,
            downloadConsentUpdatedAt: null,
            filesCount: 1,
            files: [],
            submittedAt: '2026-12-13T09:00:00.000Z',
            expiresAt: new Date(Date.now() + 3600_000).toISOString(),
          }),
        });
      },
    );

    await page.goto('/track/preserve-tok');
    await expect(page.getByRole('heading', { name: 'Order PD-4001' })).toBeVisible();

    failRefresh = true;
    await page.getByRole('button', { name: 'Refresh' }).click();
    await expect(page.getByText('Temporary refresh error.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Order PD-4001' })).toBeVisible();
  });

  test('renders filtered empty state in operator queue and clears filters cleanly', async ({
    page,
  }) => {
    await mockAppApiRoutes(page);
    const { orderSummary } = buildFixtureOrderData(
      '2026-12-13T09:00:00.000Z',
      new Date(Date.now() + 3600_000 * 6).toISOString(),
      [],
    );
    const listPath = ORDER_ROUTES.listOrders.replace(':shopId', 'shop_1');
    await page.route(`**${listPath}*`, async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname !== listPath) return route.fallback();
      if (url.searchParams.get('q')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [],
            pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
          }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [orderSummary],
          pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
        }),
      });
    });

    await page.goto('/dashboard');
    await expect(page.getByRole('button', { name: 'PD-3001' })).toBeVisible();

    await page.getByPlaceholder('Search customer or PD-1001').fill('nonexistent-order-999');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page.getByText('No matching print requests')).toBeVisible();

    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page.getByRole('button', { name: 'PD-3001' })).toBeVisible();
  });
});
