import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  expectMobileInputAndTouchCompliance,
  expectNoOverflowAndCleanA11y,
  mockAppApiRoutes,
} from './fixtures';
import { mockQuadrantPngStream } from './quadrantPng';
import { expectPrintInvoked, installPrintSpy } from './printSpy';

async function expectPdfIframeOrUnsupported(page: Page, scope: Page | Locator) {
  await expect
    .poll(async () => {
      const calls = await page.evaluate(
        () => (window as unknown as { __printCalls: string[] }).__printCalls,
      );
      if (calls.some((c) => c.startsWith('open:'))) return 'opened_tab';
      if (calls.some((c) => c.startsWith('iframe:blob:'))) return 'iframe';
      const unsupportedVisible = await scope
        .getByText(/Direct native printing is not supported/i)
        .isVisible();
      return unsupportedVisible ? 'unsupported' : 'pending';
    })
    .toMatch(/^(iframe|unsupported)$/);
}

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

    // Row actions: Edit on image only, Print on image/PDF, Download on all 3 clean files (since downloadAuthorized=true)
    await expect(page.getByRole('button', { name: 'Edit passport-photo.jpg' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit brochure.pdf' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Edit iphone.heic' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Print brochure.pdf' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Print iphone.heic' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Download iphone.heic' })).toBeVisible();

    // Single-file Edit preserves bulk selection & filters on close
    await page.getByRole('button', { name: 'Edit passport-photo.jpg' }).click();
    await expect(page.getByRole('button', { name: 'Back to order' })).toBeVisible();
    await page.getByRole('button', { name: 'Back to order' }).click();
    await expect(page.getByRole('button', { name: 'Print Selected (3)' })).toBeVisible();

    const resetPrintCalls = () =>
      page.evaluate(() => {
        (window as unknown as { __printCalls: string[] }).__printCalls.length = 0;
      });

    // Single-file Print from image row directly invokes iframe print without changing status
    await resetPrintCalls();
    await page.getByRole('button', { name: 'Print passport-photo.jpg' }).click();
    await expectPrintInvoked(page);
    await expect(page.getByRole('button', { name: 'Start Preparing' })).toBeVisible();

    // Single-file Print from PDF row never opens a new viewer tab; invokes iframe print or shows meaningful error
    await resetPrintCalls();
    await page.getByRole('button', { name: 'Print brochure.pdf' }).click();
    await expectPdfIframeOrUnsupported(page, page);
    await expect(page.getByRole('button', { name: 'Start Preparing' })).toBeVisible();

    await expect(page.locator('a[href*="/stream"]')).toHaveCount(0);
    for (const filename of ['passport-photo.jpg', 'brochure.pdf'] as const) {
      await page.getByRole('button', { name: `Open ${filename}` }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Open' })).toHaveCount(0);
      await expect(dialog.getByRole('link', { name: 'Download' })).toBeVisible();
      if (filename === 'passport-photo.jpg') {
        await expect(dialog.getByRole('button', { name: 'Edit' })).toBeVisible();
        const previewImg = dialog.locator('img');
        await expect(previewImg).toHaveAttribute('draggable', 'false');
        const contextPrevented = await previewImg.evaluate((el) => {
          const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
          return !el.dispatchEvent(ev);
        });
        expect(contextPrevented).toBe(true);
      } else {
        await expect(dialog.getByRole('button', { name: 'Edit' })).toHaveCount(0);
      }
      await resetPrintCalls();
      await dialog.getByRole('button', { name: 'Print', exact: true }).click();
      if (filename === 'passport-photo.jpg') {
        await expectPrintInvoked(page);
      } else {
        await expectPdfIframeOrUnsupported(page, dialog);
      }
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: 'Close' }).click();
      await expect(dialog).toHaveCount(0);
    }

    await page.getByRole('checkbox', { name: 'Select passport-photo.jpg' }).uncheck();
    await page.getByRole('checkbox', { name: 'Select iphone.heic' }).uncheck();
    await resetPrintCalls();
    await page.getByRole('button', { name: 'Print Selected (1)' }).click();
    await expectPdfIframeOrUnsupported(page, page);
  });

  test('keeps mobile file-action touch targets compliant without horizontal overflow', async ({
    page,
  }) => {
    await mockAppApiRoutes(page);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/dashboard');
    await page
      .getByRole('button', { name: /PD-3001/ })
      .first()
      .click();
    await expect(page.getByRole('button', { name: 'Edit passport-photo.jpg' })).toBeVisible();
    await expectMobileInputAndTouchCompliance(page);
    await expectNoOverflowAndCleanA11y(page, 'mobile request file actions');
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
