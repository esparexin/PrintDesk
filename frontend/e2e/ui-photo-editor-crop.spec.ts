import { expect, test, type Page } from '@playwright/test';
import {
  canvasSurface,
  dragBy,
  photoPlacement,
  setupEditor,
  saveAndClose,
  withTouchEditor,
  touchDragBy,
} from './photoEditorFixtures';

const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

function cropHandle(page: Page, handle: string) {
  return page.getByRole('button', { name: `Crop handle ${handle}`, exact: true });
}

async function samplePhoto(page: Page, nx: number, ny: number) {
  const placement = await photoPlacement(page).boundingBox();
  if (!placement) return [];
  return page.locator(`${canvasSurface} canvas`).evaluate(
    (canvas: HTMLCanvasElement, point) => {
      const rect = canvas.getBoundingClientRect();
      const x = ((point.x - rect.left) * canvas.width) / rect.width;
      const y = ((point.y - rect.top) * canvas.height) / rect.height;
      return Array.from(
        canvas.getContext('2d')!.getImageData(Math.floor(x), Math.floor(y), 1, 1).data,
      ).slice(0, 3);
    },
    { x: placement.x + placement.width * nx, y: placement.y + placement.height * ny },
  );
}

test('manual crop changes source content while preserving the physical frame', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  const { getSaved } = await setupEditor(page);
  const placement = photoPlacement(page);
  const beforeMove = (await placement.boundingBox())!;
  await dragBy(page, placement, 24, 18);
  expect((await placement.boundingBox())!.x).toBeGreaterThan(beforeMove.x + 10);
  await page.keyboard.press(`${mod}+z`);

  await page.getByRole('button', { name: 'Crop photo' }).click();
  const handles = [
    ['nw', 14, 14],
    ['n', 0, 8],
    ['ne', -12, 8],
    ['e', -12, 0],
    ['se', -10, -10],
    ['s', 0, -10],
    ['sw', 10, -10],
    ['w', 10, 0],
  ] as const;
  for (const [handle, dx, dy] of handles) {
    const target = cropHandle(page, handle);
    const before = (await target.boundingBox())!;
    await dragBy(page, target, dx, dy);
    const after = (await target.boundingBox())!;
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(3);
  }

  const center = cropHandle(page, 'center');
  const beforePan = (await center.boundingBox())!;
  await dragBy(page, center, -12, 0);
  expect((await center.boundingBox())!.x).toBeLessThan(beforePan.x - 5);
  await expect(page.getByRole('slider', { name: 'Rotate' })).toHaveCount(0);
  await center.press('Escape');
  await expect.poll(() => samplePhoto(page, 0.35, 0.25)).toEqual([220, 40, 40]);
  await page.getByRole('button', { name: 'Crop photo' }).click();
  await page.getByRole('button', { name: 'Reset crop', exact: true }).click();
  const west = cropHandle(page, 'w');
  const sourceWidth =
    (await cropHandle(page, 'e').boundingBox())!.x - (await west.boundingBox())!.x;
  await dragBy(page, west, sourceWidth * 0.51, 0);
  await west.press('ArrowRight');
  await west.press('Enter');
  expect(Number(await page.getByLabel('Width (mm)', { exact: true }).inputValue())).toBeLessThan(
    48,
  );
  await expect(page.getByLabel('Height (mm)', { exact: true })).toHaveValue('88');
  await expect.poll(() => samplePhoto(page, 0.35, 0.35)).toEqual([40, 200, 40]);
  await page.getByRole('button', { name: 'Before / After' }).click();
  await expect.poll(() => samplePhoto(page, 0.35, 0.35)).toEqual([220, 40, 40]);

  await page.getByRole('button', { name: 'Showing Original' }).click();
  await page.getByLabel('Photo preset').selectOption('passport_35x45');
  await page.getByRole('button', { name: 'Crop photo' }).click();
  await expect(page.getByLabel('Lock crop aspect ratio')).toBeChecked();
  await page.getByRole('button', { name: 'Apply crop' }).click();
  expect(await saveAndClose(page, getSaved)).toMatchObject({
    widthMm: 35,
    heightMm: 45,
    imageFit: 'fill',
    transform: { crop: { presetId: 'passport_35x45', aspectLocked: true } },
  });
});

test('supports touch crop dragging on a mobile viewport', async ({ browser }) => {
  await withTouchEditor(browser, async (page) => {
    await setupEditor(page);
    await page.getByRole('button', { name: 'Crop photo' }).click();
    const handle = cropHandle(page, 'se');
    await handle.scrollIntoViewIfNeeded();
    const before = (await handle.boundingBox())!;
    await touchDragBy(page, handle, -36, -36);
    const after = (await handle.boundingBox())!;
    expect(after.x).toBeLessThan(before.x - 10);
    expect(after.y).toBeLessThan(before.y - 10);
    await page.getByRole('button', { name: 'Apply crop' }).click();
    expect(Number(await page.getByLabel('Width (mm)', { exact: true }).inputValue())).toBeLessThan(
      88,
    );
    expect(Number(await page.getByLabel('Height (mm)', { exact: true }).inputValue())).toBeLessThan(
      88,
    );
  });
});
