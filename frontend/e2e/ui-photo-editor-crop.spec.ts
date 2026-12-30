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
  const target =
    (await photoPlacement(page).count()) > 0
      ? photoPlacement(page)
      : page.getByRole('region', { name: 'Crop area interior' });
  const placement = await target.boundingBox();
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

test('inline crop, rotation handle, 90° rotation, zoom-during-crop, and non-destructive recovery', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  const { getSaved } = await setupEditor(page);
  const placement = photoPlacement(page);
  const beforeMove = (await placement.boundingBox())!;
  await dragBy(page, placement, 24, 18);
  expect((await placement.boundingBox())!.x).toBeGreaterThan(beforeMove.x + 10);
  await page.keyboard.press(`${mod}+z`);

  // Direct canvas rotation handle drag + live degree readout
  const rotHandle = page.getByRole('button', { name: 'Rotate photo handle', exact: true });
  await dragBy(page, rotHandle, 45, 45);
  expect(Number(await page.getByRole('slider', { name: 'Rotate' }).inputValue())).toBeGreaterThan(
    10,
  );
  await page.keyboard.press(`${mod}+z`);
  expect(await page.getByRole('slider', { name: 'Rotate' }).inputValue()).toBe('0');

  // 90° clockwise via context menu & inline crop while rotated
  await placement.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Rotate 90° clockwise' }).click();
  expect(await page.getByRole('slider', { name: 'Rotate' }).inputValue()).toBe('90');
  await page.keyboard.press(`${mod}+z`);

  // In-place sheet cropping keeps canvas zoom & paper visible
  await page.getByRole('button', { name: 'Crop photo' }).click();
  await expect(page.getByRole('button', { name: 'Zoom in canvas' })).toBeVisible();
  await expect(page.getByText('210×297 mm sheet')).toBeVisible();

  const handles = [
    ['nw', 10, 10],
    ['n', 0, 8],
    ['ne', -10, 8],
    ['e', -10, 0],
    ['se', -8, -8],
    ['s', 0, -8],
    ['sw', 8, -8],
    ['w', 8, 0],
  ] as const;
  for (const [handle, dx, dy] of handles) {
    const target = cropHandle(page, handle);
    const before = (await target.boundingBox())!;
    await dragBy(page, target, dx, dy);
    const after = (await target.boundingBox())!;
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(3);
  }

  const interior = page.getByRole('region', { name: 'Crop area interior' });
  const beforePan = (await interior.boundingBox())!;
  await dragBy(page, interior, -10, 0);
  expect((await interior.boundingBox())!.x).toBeLessThan(beforePan.x - 4);
  // Mouse release keeps crop mode open; Escape cancels all unapplied adjustments
  await expect(page.getByText('Cropping photo in place')).toBeVisible();
  await interior.press('Escape');
  await expect(page.getByText('Cropping photo in place')).toHaveCount(0);
  await expect(page.getByText('210×297 mm sheet')).toBeVisible();
  await expect(page.getByLabel('Height (mm)', { exact: true })).toHaveValue('88');
  await expect.poll(() => samplePhoto(page, 0.35, 0.25)).toEqual([220, 40, 40]);

  // Adjust crop handle multiple times, then click empty canvas to apply and exit crop mode
  await page.getByRole('button', { name: 'Crop photo' }).click();
  await expect(page.getByRole('button', { name: 'Apply crop' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cancel crop' })).toHaveCount(0);
  const west = cropHandle(page, 'w');
  const sourceWidth =
    (await cropHandle(page, 'e').boundingBox())!.x - (await west.boundingBox())!.x;
  await dragBy(page, west, sourceWidth * 0.51, 0);
  await west.press('ArrowRight');
  await expect(page.getByText('Cropping photo in place')).toBeVisible();
  const sheetBox = (await page.locator(canvasSurface).boundingBox())!;
  await page.mouse.click(sheetBox.x + sheetBox.width - 12, sheetBox.y + sheetBox.height - 12);
  await expect(page.getByText('Cropping photo in place')).toHaveCount(0);
  await expect(page.getByText('210×297 mm sheet')).toBeVisible();
  expect(Number(await page.getByLabel('Width (mm)', { exact: true }).inputValue())).toBeLessThan(
    48,
  );
  await expect(page.getByLabel('Height (mm)', { exact: true })).toHaveValue('88');
  await expect.poll(() => samplePhoto(page, 0.35, 0.35)).toEqual([40, 200, 40]);

  // Re-enter crop mode, recover left half non-destructively, and apply via Enter
  await page.getByRole('button', { name: 'Crop photo' }).click();
  await dragBy(page, cropHandle(page, 'w'), -sourceWidth * 0.52, 0);
  await cropHandle(page, 'w').press('Enter');
  await expect(page.getByText('Cropping photo in place')).toHaveCount(0);
  await expect(page.getByText('210×297 mm sheet')).toBeVisible();
  expect(Number(await page.getByLabel('Width (mm)', { exact: true }).inputValue())).toBeGreaterThan(
    80,
  );

  await page.getByRole('button', { name: 'Before / After' }).click();
  await expect.poll(() => samplePhoto(page, 0.35, 0.35)).toEqual([220, 40, 40]);

  await page.getByRole('button', { name: 'Showing Original' }).click();
  await page.getByLabel('Photo Preset Sizes').selectOption('passport_2x2');
  await expect(page.getByRole('button', { name: 'Keep full photo' })).toHaveCount(0);
  await expect(page.getByLabel('Width (mm)', { exact: true })).toHaveValue('50.8');
  await expect(page.getByLabel('Height (mm)', { exact: true })).toHaveValue('50.8');

  await page.getByLabel('Photo Preset Sizes').selectOption('passport_35x45');
  await expect(page.getByLabel('Width (mm)', { exact: true })).toHaveValue('35');
  await expect(page.getByLabel('Height (mm)', { exact: true })).toHaveValue('45');
  await page.locator(canvasSurface).locator('button[aria-pressed]').first().focus();
  await page.keyboard.press(`${mod}+z`);
  expect(await saveAndClose(page, getSaved)).toMatchObject({
    resizeAspectLocked: true,
    transform: { crop: { presetId: 'passport_2x2', aspectLocked: true } },
  });
});

test('supports touch crop and touch rotation dragging on a mobile viewport', async ({
  browser,
}) => {
  await withTouchEditor(browser, async (page) => {
    await setupEditor(page);
    const rotHandle = page.getByRole('button', { name: 'Rotate photo handle', exact: true });
    await touchDragBy(page, rotHandle, 36, 36);
    expect(Number(await page.getByRole('slider', { name: 'Rotate' }).inputValue())).toBeGreaterThan(
      5,
    );
    await page.getByRole('button', { name: 'Reset image transform' }).click();

    await page.getByRole('button', { name: 'Crop photo' }).click();
    const handle = cropHandle(page, 'se');
    await handle.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center' }));
    const before = (await handle.boundingBox())!;
    await touchDragBy(page, handle, -32, -32);
    const after = (await handle.boundingBox())!;
    expect(after.x).toBeLessThan(before.x - 10);
    expect(after.y).toBeLessThan(before.y - 10);
    expect(Number(await page.getByLabel('Width (mm)', { exact: true }).inputValue())).toBeLessThan(
      88,
    );
    expect(Number(await page.getByLabel('Height (mm)', { exact: true }).inputValue())).toBeLessThan(
      88,
    );
    await handle.press('Enter');
    await expect(page.getByText('Cropping photo in place')).toHaveCount(0);
    await expect(page.getByText('210×297 mm sheet')).toBeVisible();
  });
});

test('keeps sibling photos visible during rotated+flipped zoomed inline crop and verifies snap guides', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await setupEditor(page);
  await page.getByRole('button', { name: '+ Add', exact: true }).click();
  await expect(
    page.locator(canvasSurface).getByRole('button', { name: /^passport-photo.jpg/ }),
  ).toHaveCount(2);

  // Move active copy close to sibling alignment to verify snap guide renders, then bypass with Alt
  const second = page
    .locator(canvasSurface)
    .getByRole('button', { name: /^passport-photo.jpg/ })
    .nth(1);
  const box = (await second.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 4, box.y + box.height / 2 + 20, { steps: 6 });
  await expect(page.locator(`${canvasSurface} [data-snap-guide]`).first()).toBeVisible();
  await page.keyboard.down('Alt');
  await page.mouse.move(box.x + box.width / 2 - 3, box.y + box.height / 2 + 24, { steps: 3 });
  await expect(page.locator(`${canvasSurface} [data-snap-guide]`)).toHaveCount(0);
  await page.keyboard.up('Alt');
  await page.mouse.up();

  // Rotate to 45 deg, flip horizontal, zoom in canvas, then inline crop while sibling remains visible
  await page.getByRole('slider', { name: 'Rotate' }).fill('45');
  await page.getByRole('button', { name: /Advanced geometry/ }).click();
  await page.getByRole('button', { name: 'Flip H' }).click();
  await page.getByRole('button', { name: 'Zoom in canvas' }).click();
  await page.getByRole('button', { name: 'Pan', exact: true }).click();
  await dragBy(page, page.locator(canvasSurface), 0, 150);
  await page.getByRole('button', { name: 'Pan', exact: true }).click();
  const preCropWidth = Number(await page.getByLabel('Width (mm)', { exact: true }).inputValue());
  await page.getByRole('button', { name: 'Crop photo' }).click();
  await expect(
    page.locator(canvasSurface).getByRole('button', { name: /^passport-photo.jpg/ }),
  ).toHaveCount(1);
  await dragBy(page, cropHandle(page, 'nw'), 14, 14);
  expect(Number(await page.getByLabel('Width (mm)', { exact: true }).inputValue())).toBeLessThan(
    preCropWidth - 2,
  );
  await cropHandle(page, 'nw').press('Enter');
  await expect(page.getByText('Cropping photo in place')).toHaveCount(0);
  await expect(page.getByText('210×297 mm sheet')).toBeVisible();
  await page.keyboard.press(`${mod}+z`);
  expect(Number(await page.getByLabel('Width (mm)', { exact: true }).inputValue())).toBeCloseTo(
    preCropWidth,
    1,
  );
});
