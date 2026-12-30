import { expect, test } from '@playwright/test';
import { canvasSurface, dragBy, saveAndClose, setupEditor } from './photoEditorFixtures';

test('changing paper size, Fit to Paper, alignment, pan, and canvas zoom preserves print accuracy', async ({
  page,
}) => {
  const { getSaved } = await setupEditor(page, 96, 48);
  const canvas = page.locator(canvasSurface);
  const photos = canvas.locator('button[aria-pressed]');
  const expectDims = async (w: string, h: string) => {
    await expect(page.getByLabel('Width (mm)')).toHaveValue(w);
    await expect(page.getByLabel('Height (mm)')).toHaveValue(h);
  };
  await expectDims('88', '44');

  const paperSizes = page.getByLabel('Paper Sizes');
  await expect(paperSizes).toBeVisible();
  await paperSizes.selectOption('sheet_a5');
  await expect(page.getByText('148×210 mm sheet')).toBeVisible();
  await expectDims('88', '44');

  await paperSizes.selectOption('sheet_a3');
  await expect(page.getByText('297×420 mm sheet')).toBeVisible();
  await expectDims('88', '44');

  // Paper orientation switches canvas dimensions without altering photo dimensions or rotation.
  await page.getByLabel('Rotate angle (degrees)').fill('-15');
  await page.getByRole('button', { name: 'landscape', exact: true }).click();
  await expect(page.getByText('420×297 mm sheet')).toBeVisible();
  await expectDims('88', '44');
  await expect(page.getByRole('slider', { name: 'Rotate' })).toHaveValue('-15');
  await page.getByLabel('Rotate angle (degrees)').fill('0');
  await page.getByRole('button', { name: 'portrait', exact: true }).click();
  await expect(page.getByText('297×420 mm sheet')).toBeVisible();

  // Fit View and Zoom change only display zoom & pan, never actual photo dimensions.
  const beforeZoom = (await canvas.boundingBox())!;
  await page.getByRole('button', { name: 'Zoom in canvas' }).click();
  await expect(page.getByRole('button', { name: /reset canvas zoom/i })).toHaveText('125%');
  const zoomed = (await canvas.boundingBox())!;
  expect(zoomed.width).toBeGreaterThan(beforeZoom.width + 20);
  await expectDims('88', '44');

  // Pan mode drags zoomed canvas smoothly without scrollbars, and Fit View resets display zoom/pan.
  await page.getByRole('button', { name: 'Pan', exact: true }).click();
  await dragBy(page, canvas, 30, 20);
  await page.getByRole('button', { name: 'Fit View' }).click();
  await expect(page.getByRole('button', { name: /reset canvas zoom/i })).toHaveText('100%');
  await expect(page.getByRole('button', { name: 'Pan', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  );

  // Fit to Paper scales actual photo dimensions to paper preserving 2:1 aspect without distortion.
  await page.getByRole('button', { name: 'Fit to Paper' }).click();
  await expectDims('297', '148.5');

  // Undo restores previous photo dimensions; Center aligns on sheet.
  await photos.first().focus();
  await page.keyboard.press(`${process.platform === 'darwin' ? 'Meta' : 'Control'}+z`);
  await expectDims('88', '44');
  await page.getByRole('button', { name: 'Center', exact: true }).click();

  await photos.first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: /Duplicate/ }).click();
  await expect(photos).toHaveCount(2);

  await saveAndClose(page, getSaved);
  const saved = getSaved()!;
  expect(saved.canvas.presetId).toBe('sheet_a3');
  expect(saved.canvas.widthMm).toBe(297);
  expect(saved.canvas.heightMm).toBe(420);
  expect(saved.items.every((item) => item.widthMm === 88 && item.heightMm === 44)).toBe(true);
});

test('brush strokes map to the visible source after rotating the photo', async ({ page }) => {
  const { getSaved } = await setupEditor(page, 96, 48);
  await page.getByRole('slider', { name: 'Rotate', exact: true }).press('ArrowRight');
  await page.getByRole('tab', { name: 'Background' }).click();
  await page.getByRole('button', { name: 'Remove Background', exact: true }).click();
  await page.getByRole('button', { name: 'Refine edges' }).click();
  await page.getByRole('button', { name: 'erase', exact: true }).click();
  const brush = page.getByRole('button', { name: 'Brush on source photo', exact: true });
  await dragBy(page, brush, 20, 10);
  await page.getByRole('button', { name: 'Move', exact: true }).click();

  const photo = await saveAndClose(page, getSaved);
  expect(photo?.background?.brushStrokes).toHaveLength(1);
  const points = photo!.background!.brushStrokes[0]!.points;
  expect(points[0]?.x).toBeCloseTo(0.5, 2);
  expect(points[0]?.y).toBeCloseTo(0.5, 2);
  expect(points.at(-1)!.x).toBeGreaterThan(0.5);
  expect(points.at(-1)!.y).toBeGreaterThan(0.5);
});

test('selection boundary rotates tightly with a 90-degree rotated image without empty margins', async ({
  page,
}) => {
  await setupEditor(page, 96, 48);
  const placement = page.locator(canvasSurface).locator('button[aria-pressed]').first();
  const initialBox = (await placement.boundingBox())!;
  expect(initialBox.width).toBeGreaterThan(initialBox.height * 1.8);

  const rotate = page.getByRole('slider', { name: 'Rotate', exact: true });
  await rotate.fill('90');
  await rotate.dispatchEvent('change');

  await expect
    .poll(async () => {
      const rotatedBox = (await placement.boundingBox())!;
      return rotatedBox.height / Math.max(1, rotatedBox.width);
    })
    .toBeGreaterThan(1.8);

  const seHandle = page.getByRole('button', { name: 'Resize handle se', exact: true });
  const handleBox = (await seHandle.boundingBox())!;
  const rotatedBox = (await placement.boundingBox())!;
  expect(handleBox.x + handleBox.width / 2).toBeCloseTo(rotatedBox.x, 0);
  expect(handleBox.y + handleBox.height / 2).toBeCloseTo(rotatedBox.y + rotatedBox.height, 0);
});
