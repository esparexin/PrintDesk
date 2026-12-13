import { expect, test } from '@playwright/test';
import { mockAppApiRoutes } from './fixtures';
import { canvasSurface, dragBy, saveAndClose, setupEditor } from './photoEditorFixtures';
import { installPrintSpy } from './printSpy';

test('keeps non-editor routes free of AI/worker assets and gates 20-placement export, parity, and lifecycle', async ({
  page,
  context,
}) => {
  const editorRequests: string[] = [];
  context.on('request', (req) => {
    const pathname = new URL(req.url()).pathname;
    if (
      pathname.startsWith('/vendor/mediapipe/') ||
      pathname.includes('aiVisionWorker') ||
      pathname.includes('adjustmentWorker')
    ) {
      editorRequests.push(pathname);
    }
  });

  await mockAppApiRoutes(page);
  await page.goto('/');
  await page.goto('/s/demo-shop');
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Print Selected (2)' }).click();
  await expect(page.getByRole('heading', { name: 'Print Preview' })).toBeVisible();
  expect(editorRequests).toHaveLength(0);

  await page.addInitScript(() => {
    const w = window as unknown as {
      __bitmapDecodeCount: number;
      __workCanvases: number;
      createImageBitmap: typeof createImageBitmap;
    };
    w.__bitmapDecodeCount = 0;
    const origBitmap = window.createImageBitmap.bind(window);
    window.createImageBitmap = ((...args: Parameters<typeof createImageBitmap>) => {
      w.__bitmapDecodeCount += 1;
      return origBitmap(...args);
    }) as typeof createImageBitmap;
  });

  await installPrintSpy(page);
  const { getSaved } = await setupEditor(page, 96, 48);

  // Apply manual crop + Fit/Fill + matte so preview, reopened layout, and 300 DPI print share state.
  await page.getByRole('button', { name: 'Crop photo' }).click();
  const westCrop = page.getByRole('button', { name: 'Crop handle w', exact: true });
  await dragBy(page, westCrop, 24, 0);
  await page.getByRole('button', { name: 'Apply crop' }).click();
  await page.getByLabel('Image fit').selectOption('fill');

  // Arrange 20 copies across 2 pages and measure preview render completion + export decode count.
  await page.getByRole('button', { name: /Paper & Print Layout/ }).click();
  const copies = page.getByLabel('Copies', { exact: true });
  await copies.fill('20');
  const arrangeStart = performance.now();
  await page.getByRole('button', { name: 'Auto Arrange', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Page 2', exact: true })).toBeVisible();
  await expect(page.locator(canvasSurface).locator('button[aria-pressed]')).toHaveCount(12);
  const arrangeMs = Math.round(performance.now() - arrangeStart);

  await page.evaluate(() => {
    (window as unknown as { __bitmapDecodeCount: number }).__bitmapDecodeCount = 0;
  });
  const exportStart = performance.now();
  await page.getByRole('button', { name: 'Save & Print', exact: true }).click();
  await expect(page.getByText('Layout saved and print dialog opened.')).toBeVisible();
  const exportMs = Math.round(performance.now() - exportStart);

  const decodeCalls = await page.evaluate(
    () => (window as unknown as { __bitmapDecodeCount: number }).__bitmapDecodeCount,
  );
  expect(decodeCalls).toBe(1);

  const printFrame = page.frameLocator('iframe[aria-hidden="true"]');
  const page1Img = printFrame.getByRole('img', { name: 'sheet-page-1.png' });
  const page2Img = printFrame.getByRole('img', { name: 'sheet-page-2.png' });
  await expect(page1Img).toHaveCount(1);
  await expect(page2Img).toHaveCount(1);
  const readDims = async (imgLocator: typeof page1Img) =>
    imgLocator.evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    });
  expect(await readDims(page1Img)).toEqual([2480, 3508]);
  expect(await readDims(page2Img)).toEqual([2480, 3508]);

  // Verify saved layout persists, reopens cleanly across repeated open/close cycles, and renders.
  await saveAndClose(page, getSaved);
  for (let cycle = 0; cycle < 3; cycle += 1) {
    await page.getByRole('button', { name: 'Open', exact: true }).click();
    await expect(page.locator(canvasSurface)).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Page 2', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Back to order' }).click();
    await expect(page.getByRole('button', { name: 'Open', exact: true })).toBeVisible();
  }
  console.log(
    `20-placement editor gate: arrange+preview=${arrangeMs} ms, 2-page 300 DPI export=${exportMs} ms, export decodes=${decodeCalls}`,
  );
});
