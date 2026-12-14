import { expect, test, type Page } from '@playwright/test';
import { mockAppApiRoutes } from './fixtures';
import { mockQuadrantPngStream } from './quadrantPng';
import { installPrintSpy } from './printSpy';

async function expectPrintInvoked(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { __printCalls: string[] }).__printCalls.length),
    )
    .toBeGreaterThan(0);
}

test.describe('PR 2 Print reliability, unsupported tab gating, Save & Print, and simplified inspector', () => {
  test('gates HEIC from Edit Selected, resets print banner across tabs, and falls back for PDFs', async ({
    page,
  }) => {
    await installPrintSpy(page);
    await mockAppApiRoutes(page, [
      {
        id: 'f_heic',
        assetId: 'as_heic',
        originalFilename: 'iphone.heic',
        extension: 'heic',
        mimeType: 'image/heic',
        sizeBytes: 50_000,
        stage: 'originals',
        scanStatus: 'CLEAN',
        failureReason: null,
      },
    ]);

    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/dashboard');

    await page.getByRole('checkbox', { name: 'Select iphone.heic' }).check();
    await expect(page.getByRole('button', { name: 'Print Selected (3)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit Selected (1)' })).toBeVisible();

    await page.getByRole('button', { name: 'Print Selected (3)' }).click();
    await page.getByRole('tab', { name: /brochure\.pdf/ }).click();
    await page.getByRole('button', { name: 'Print brochure.pdf' }).click();

    await expectPrintInvoked(page);
    await expect(page.getByRole('button', { name: 'Retry Print' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(0);

    await page.getByRole('tab', { name: /iphone\.heic/ }).click();
    await expect(page.getByRole('button', { name: 'Preview unsupported' })).toBeDisabled();
    await expect(
      page.getByText(/Native print dialog opened|Opened PDF in a new print tab/i),
    ).toHaveCount(0);

    await page.getByRole('tab', { name: /passport-photo\.jpg/ }).click();
    await expect(page.getByRole('button', { name: 'Print passport-photo.jpg' })).toBeEnabled();
  });

  test('renders simplified inspector groups and finishes Save & Print even if save API fails', async ({
    page,
  }) => {
    await installPrintSpy(page);
    await mockAppApiRoutes(page);
    await mockQuadrantPngStream(page);
    await page.route('**/layouts', (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({ status: 500, json: { error: { code: 'ERR', message: 'Save down' } } })
        : route.fallback(),
    );

    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/dashboard');
    await page.getByRole('button', { name: 'Edit Selected (1)' }).click();

    await expect(page.getByText('Advanced geometry')).toBeVisible();
    await expect(page.getByRole('slider', { name: 'Perspective tilt' })).not.toBeVisible();
    await page.getByText('Advanced geometry').click();
    await expect(page.getByRole('slider', { name: 'Perspective tilt' })).toBeVisible();

    await page.getByRole('button', { name: /Photo Enhancement/ }).click();
    await expect(page.getByRole('slider', { name: 'Brightness' })).toBeVisible();
    await expect(page.getByRole('slider', { name: 'Exposure' })).not.toBeVisible();
    await page.getByText('Fine-tune color & noise').click();
    await expect(page.getByRole('slider', { name: 'Exposure' })).toBeVisible();

    await page.getByRole('button', { name: /Paper Size/ }).click();
    await expect(page.getByLabel('Paper Sizes')).toBeVisible();
    await expect(page.getByLabel('Cutting guides')).not.toBeChecked();
    await expect(page.getByLabel('Units')).toHaveCount(0);
    await expect(page.getByLabel('Snap')).toHaveCount(0);

    await page
      .locator('[data-canvas-surface="true"] button[aria-pressed]')
      .first()
      .click({ button: 'right' });
    await expect(page.getByRole('menuitem', { name: /Duplicate/ })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: /Copy/ })).toBeVisible();
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Save & Print' }).click();
    await expectPrintInvoked(page);
    await expect(
      page.getByText(/Print dialog opened, but layout could not be saved/i),
    ).toBeVisible();
  });
});
