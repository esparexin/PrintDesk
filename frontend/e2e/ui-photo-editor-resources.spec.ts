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

  await installPrintSpy(page);
  await mockAppApiRoutes(page);
  await page.goto('/');
  await page.goto('/s/demo-shop');
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Print Selected (2)' }).click();
  await expect(page.getByRole('heading', { name: 'Print Preview' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Print Selected (2)' })).toBeVisible();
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

  const { getSaved } = await setupEditor(page, 96, 48);

  // Dragging crop handle keeps crop open; clicking empty canvas applies and exits crop mode.
  await page.getByRole('button', { name: 'Crop photo' }).click();
  const westCrop = page.getByRole('button', { name: 'Crop handle w', exact: true });
  await dragBy(page, westCrop, 24, 0);
  await page.locator(canvasSurface).click({ position: { x: 20, y: 180 } });
  await expect(page.getByText('Cropping photo in place')).toHaveCount(0);
  await expect(page.getByText('210×297 mm sheet')).toBeVisible();

  // Duplicate to 20 placements across the sheet and measure preview render completion + export decode count.
  const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
  await page.locator(canvasSurface).locator('button[aria-pressed]').first().focus();
  const arrangeStart = performance.now();
  for (let i = 0; i < 19; i += 1) {
    await page.keyboard.press(`${mod}+d`);
  }
  await expect(page.locator(canvasSurface).locator('button[aria-pressed]')).toHaveCount(20);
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
  await expect(page1Img).toHaveCount(1);
  const readDims = async (imgLocator: typeof page1Img) =>
    imgLocator.evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    });
  expect(await readDims(page1Img)).toEqual([2480, 3508]);

  // Verify saved layout persists, reopens cleanly across repeated open/close cycles, and renders.
  await saveAndClose(page, getSaved);
  for (let cycle = 0; cycle < 3; cycle += 1) {
    await page.getByRole('button', { name: 'Open', exact: true }).click();
    await expect(page.locator(canvasSurface)).toBeVisible();
    await expect(page.locator(canvasSurface).locator('button[aria-pressed]')).toHaveCount(20);
    await page.getByRole('button', { name: 'Back to order' }).click();
    await expect(page.getByRole('button', { name: 'Open', exact: true })).toBeVisible();
  }
  console.log(
    `20-placement editor gate: arrange+preview=${arrangeMs} ms, 300 DPI export=${exportMs} ms, export decodes=${decodeCalls}`,
  );
});
