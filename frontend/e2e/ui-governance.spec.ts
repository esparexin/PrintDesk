import { expect, test } from '@playwright/test';
import {
  VIEWPORT_WIDTHS,
  expectMobileInputAndTouchCompliance,
  expectNoOverflowAndCleanA11y,
  mockAppApiRoutes,
} from './fixtures';
import { expectPrintInvoked, installPrintSpy } from './printSpy';

const captureShot = async (page: import('@playwright/test').Page, name: string) => {
  if (process.env.CAPTURE_PR5_SHOTS === '1') {
    await page.screenshot({ path: `test-results/pr5-shots/${name}` });
  }
};

test.describe('PR 5 application-wide UI/UX, responsive & accessibility governance', () => {
  test('verifies public marketing pages, drawer keyboard/focus, and updated messaging across viewports', async ({
    page,
  }) => {
    for (const route of ['/', '/features', '/how-it-works', '/about', '/faq']) {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(route);
      await expect(page.locator('h1')).toHaveCount(1);
      const bodyText = await page.locator('main').innerText();
      expect(bodyText).not.toMatch(/Conceptual preview|Planned with uploads|Upcoming sharing/i);
      await expectNoOverflowAndCleanA11y(page, `public ${route} 1280px`);
    }

    for (const width of VIEWPORT_WIDTHS) {
      await page.setViewportSize({ width, height: 812 });
      await page.goto('/');
      await expectNoOverflowAndCleanA11y(page, `home ${width}px`);
    }

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await captureShot(page, 'pr5-home-mobile-375.png');
    await expect(page.locator('header').getByRole('link', { name: 'Register Free' })).toHaveCount(
      0,
    );
    await page.getByRole('button', { name: '2 / 4 · Native PDF Print' }).click();
    await expect(page.getByText('2 / 4 · Native PDF Print')).toBeVisible();
    await expectNoOverflowAndCleanA11y(page, 'home slide 2 375px');

    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    const mobileNav = page.getByRole('dialog', { name: 'Mobile navigation' });
    await expect(mobileNav).toBeVisible();
    await expect(mobileNav.getByRole('link', { name: 'Register Free' })).toBeVisible();
    await expect(mobileNav.getByRole('link', { name: 'Login' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(mobileNav).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Open navigation menu' })).toBeFocused();
  });

  test('verifies storefront two-step dialog, order tracking, login, and mobile 16px/44px compliance', async ({
    page,
  }) => {
    await installPrintSpy(page);
    await mockAppApiRoutes(page);
    await page.route('**/s3.invalid/**', (route) => route.fulfill({ status: 200 }));
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto('/s/demo-shop');
    await expect(page.locator('header').getByText('Demo Print Counter')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Upload PDFs or photos' })).toBeVisible();
    await expectMobileInputAndTouchCompliance(page);
    await expectNoOverflowAndCleanA11y(page, 'storefront step 1 320px');

    await page.setViewportSize({ width: 375, height: 667 });
    await page.locator('#customer-name').fill('Kalyan');
    await page.locator('#customer-file-input').setInputFiles({
      name: 'doc.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF\n'),
    });
    const dialog = page.locator('dialog[open]');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Name:')).toBeVisible();
    await dialog.getByRole('button', { name: 'Edit' }).click();
    await dialog.locator('#dialog-customer-name').fill('Kalyan Rao');
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(dialog.getByText('Kalyan Rao')).toBeVisible();

    await dialog.locator('#print-instructions').focus();
    const ctaBox = await dialog.getByRole('button', { name: 'Submit' }).boundingBox();
    expect(ctaBox).not.toBeNull();
    expect(ctaBox!.y + ctaBox!.height).toBeLessThanOrEqual(667);
    await expect(dialog.getByText('Allow this shop to download my files')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Add more files' })).toBeVisible();
    await captureShot(page, 'pr5-storefront-se-focused-375x667.png');

    await page.setViewportSize({ width: 375, height: 812 });
    await expectMobileInputAndTouchCompliance(page);
    await expectNoOverflowAndCleanA11y(page, 'storefront step 2 375px');
    await captureShot(page, 'pr5-storefront-mobile-375.png');

    await dialog.getByRole('button', { name: 'Submit' }).click();
    await expect(dialog.getByRole('heading', { name: 'Files sent successfully!' })).toBeVisible();
    await expect(
      dialog.getByText('Your files have been securely sent to Demo Print Counter.'),
    ).toBeVisible();
    await expect(dialog.getByText('Track My Request')).toHaveCount(0);
    await expectNoOverflowAndCleanA11y(page, 'storefront success 375px');
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(dialog).toHaveCount(0);

    await page.goto('/track/demo-track-token');
    await expect(page.getByRole('heading', { name: 'Order PD-3001' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Turn off downloads' })).toBeVisible();
    await expect(page.getByText(/Allow the shop owner and authorized staff/i)).toHaveCount(0);
    await expectMobileInputAndTouchCompliance(page);
    await expectNoOverflowAndCleanA11y(page, 'tracking 375px');
    await captureShot(page, 'pr5-tracking-mobile-375.png');

    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Operator sign in' })).toBeVisible();
    await expectMobileInputAndTouchCompliance(page);
    await expectNoOverflowAndCleanA11y(page, 'login 375px');
  });

  test('verifies authenticated dashboard across all viewports and shop management dialogs', async ({
    page,
  }) => {
    await installPrintSpy(page);
    await mockAppApiRoutes(page);

    for (const width of VIEWPORT_WIDTHS) {
      await page.setViewportSize({ width, height: 820 });
      await page.goto('/dashboard');
      await expect(page.getByRole('combobox', { name: 'Active shop workspace' })).toBeVisible();
      await expect(page.getByText('PD-3001').locator('visible=true').first()).toBeVisible();
      await expectNoOverflowAndCleanA11y(page, `dashboard ${width}px`);
    }

    await page.setViewportSize({ width: 375, height: 812 });
    await captureShot(page, 'pr5-dashboard-mobile-375.png');

    await page.setViewportSize({ width: 1280, height: 820 });
    await expect(page.getByRole('button', { name: 'Print Selected (2)' })).toBeVisible();
    await captureShot(page, 'pr5-dashboard-desktop-1280.png');

    await page.getByRole('button', { name: 'Shop Profile' }).click();
    await expect(page.getByRole('heading', { name: 'Business Identity & Address' })).toBeVisible();
    await expectNoOverflowAndCleanA11y(page, 'dashboard shop-profile 1280px');

    await page.getByRole('button', { name: 'Activity History' }).click();
    await expect(page.getByRole('heading', { name: 'Activity history' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Apply filters' })).toBeVisible();
    await expectNoOverflowAndCleanA11y(page, 'dashboard activity 1280px');

    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByRole('heading', { name: 'Danger zone' })).toBeVisible();
    await page.getByRole('button', { name: 'Delete shop' }).click();
    await expect(page.getByRole('heading', { name: 'Delete Sunrise Print?' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'Delete Sunrise Print?' })).not.toBeVisible();

    await page.getByRole('button', { name: 'Staff' }).click();
    await expect(page.getByRole('heading', { name: 'Team access' })).toBeVisible();
    await page.getByRole('button', { name: 'Remove' }).first().click();
    await expect(page.getByRole('heading', { name: 'Remove team member?' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'Remove team member?' })).not.toBeVisible();
  });

  test('verifies lazy photo editor and print workspace flows across desktop and mobile', async ({
    page,
  }) => {
    await installPrintSpy(page);
    await mockAppApiRoutes(page);
    await page.setViewportSize({ width: 1280, height: 820 });
    await page.goto('/dashboard');
    await expect(page.getByRole('button', { name: 'Edit Selected (1)' })).toBeVisible();

    await page.getByRole('button', { name: 'Edit Selected (1)' }).click();
    await expect(page.locator('[data-canvas-surface="true"]')).toBeVisible();
    await page.getByRole('button', { name: /Photo Enhancement/ }).click();
    await expect(page.getByRole('slider', { name: 'Brightness' })).toBeVisible();
    await expectNoOverflowAndCleanA11y(page, 'photo-editor 1280px');
    await captureShot(page, 'pr5-editor-desktop-1280.png');

    await page.getByLabel('Layout name').fill('Passport Custom Modified');
    await page.getByRole('button', { name: 'Back to order' }).click();
    await expect(page.getByRole('heading', { name: 'Discard unsaved edits?' })).toBeVisible();
    await page.getByRole('button', { name: 'Discard changes' }).click();
    await expect(page.getByRole('button', { name: 'Print Selected (2)' })).toBeVisible();

    await page.getByRole('button', { name: 'Print Selected (2)' }).click();
    await expectPrintInvoked(page);
    await expect(page.getByRole('button', { name: 'Retry Print' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Start Preparing' })).toBeVisible();
    await expectNoOverflowAndCleanA11y(page, 'direct-print 1280px');

    await page.setViewportSize({ width: 375, height: 812 });
    await expectNoOverflowAndCleanA11y(page, 'direct-print 375px');
  });
});
