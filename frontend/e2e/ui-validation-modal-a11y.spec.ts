import { expect, test } from '@playwright/test';
import { SHOP_ROUTES } from '@printdesk/contracts';
import { expectNoOverflowAndCleanA11y, mockAppApiRoutes } from './fixtures';

test.describe('Option A form validation, modal error feedback, and keyboard accessibility', () => {
  test('verifies skip link, nested address inline validation, modal-local error, and drawer focus return', async ({
    page,
  }) => {
    await mockAppApiRoutes(page);
    await page.route(`**${SHOP_ROUTES.detail.replace(':shopId', 'shop_1')}`, async (route) => {
      if (route.request().method() === 'DELETE') {
        return route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({
            code: 'CONFLICT',
            message: 'Resolve active print requests before deleting this shop.',
          }),
        });
      }
      return route.fallback();
    });

    await page.setViewportSize({ width: 1280, height: 820 });
    await page.goto('/dashboard');

    // Skip link focuses main landmark
    await page.keyboard.press('Tab');
    const skipLink = page.getByRole('link', { name: 'Skip to main content' });
    await expect(skipLink).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main-content')).toBeFocused();

    // Nested address validation renders inline and focuses the invalid PIN field
    await page.getByRole('button', { name: 'Shop Profile' }).click();
    await expect(page.getByRole('heading', { name: 'Business Identity & Address' })).toBeVisible();
    const pinInput = page.locator('#shop-prof-address-pinCode');
    await pinInput.fill('abc');
    await page.getByRole('button', { name: 'Save shop profile' }).click();
    await expect(page.getByText('Enter a valid 6-digit PIN code')).toBeVisible();
    await expect(pinInput).toBeFocused();

    // Modal error displays inside open ConfirmDialog and restores focus on close
    await page.getByRole('button', { name: 'Settings' }).click();
    const deleteTrigger = page.getByRole('button', { name: 'Delete shop' });
    await deleteTrigger.click();
    const dialog = page.locator('dialog[open]');
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Type "sunrise-print" to confirm').fill('sunrise-print');
    await dialog.getByRole('button', { name: 'Permanently delete shop' }).click();
    await expect(
      dialog.getByText('Resolve active print requests before deleting this shop.'),
    ).toBeVisible();
    await expectNoOverflowAndCleanA11y(page, 'delete shop modal error 1280px');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(deleteTrigger).toBeFocused();

    // Mobile WorkspaceTopNav drawer restores focus to Menu trigger after Escape
    await page.setViewportSize({ width: 375, height: 812 });
    const menuTrigger = page.getByRole('button', { name: 'Menu', exact: true });
    await menuTrigger.click();
    await expect(page.getByRole('dialog', { name: 'Workspace menu' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Workspace menu' })).toHaveCount(0);
    await expect(menuTrigger).toBeFocused();
  });
});
