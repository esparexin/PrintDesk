import { expect, test } from '@playwright/test';
import { mockAppApiRoutes } from './fixtures';
import { mockQuadrantPngStream } from './quadrantPng';
import { expectPrintInvoked, installPrintSpy } from './printSpy';

test.describe('PR 2 Print reliability, unsupported tab gating, Save & Print, and simplified inspector', () => {
  test('gates HEIC from Edit Selected, triggers native print directly from request detail, and keeps request status unchanged', async ({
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
    await expectPrintInvoked(page);

    await expect(page.getByRole('heading', { name: 'Print Preview' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Retry Print' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Print Selected (3)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start Preparing' })).toBeVisible();
    await expect(page.getByText(/HEIC preview\/printing is not natively supported/i)).toBeVisible();

    await expect(page.locator('a[href*="/stream"]')).toHaveCount(0);
    for (const filename of ['passport-photo.jpg', 'brochure.pdf'] as const) {
      await page.getByRole('button', { name: `Open ${filename}` }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      if (filename === 'passport-photo.jpg') {
        const previewImg = dialog.locator('img');
        await expect(previewImg).toHaveAttribute('draggable', 'false');
        const contextPrevented = await previewImg.evaluate((el) => {
          const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
          return !el.dispatchEvent(ev);
        });
        expect(contextPrevented).toBe(true);
      }
      await page.evaluate(() => {
        (window as unknown as { __printCalls: string[] }).__printCalls.length = 0;
      });
      await dialog.getByRole('button', { name: 'Print', exact: true }).click();
      await expectPrintInvoked(page);
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: 'Close' }).click();
      await expect(dialog).toHaveCount(0);
    }

    await page.getByRole('checkbox', { name: 'Select passport-photo.jpg' }).uncheck();
    await page.getByRole('checkbox', { name: 'Select iphone.heic' }).uncheck();
    await page.evaluate(() => {
      (window as unknown as { __printCalls: string[] }).__printCalls.length = 0;
    });
    await page.getByRole('button', { name: 'Print Selected (1)' }).click();
    await expectPrintInvoked(page);
    const pdfCalls = await page.evaluate(
      () => (window as unknown as { __printCalls: string[] }).__printCalls,
    );
    expect(pdfCalls[0]).toMatch(/^(iframe|open):blob:/);
    await expect(page.getByText(/Browser could not open the native print dialog/i)).toHaveCount(0);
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
