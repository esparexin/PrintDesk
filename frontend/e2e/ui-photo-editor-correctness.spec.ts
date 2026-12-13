import { expect, test } from '@playwright/test';
import { canvasSurface, dragBy, saveAndClose, setupEditor } from './photoEditorFixtures';

test('arrangement preserves unselected photos and page selection, and rejects out-of-range sheet values', async ({
  page,
}) => {
  const { getSaved } = await setupEditor(page, 96, 48);
  const canvas = page.locator(canvasSurface);
  const photos = canvas.locator('button[aria-pressed]');
  await page.getByRole('button', { name: /Paper & Print Layout/ }).click();
  await page.getByRole('button', { name: 'Layout options' }).click();
  const gap = page.getByLabel('Gap (mm)');
  await gap.fill('99');
  await gap.press('Enter');
  await expect(gap).toHaveValue('3');
  await expect(gap).toHaveAttribute('aria-invalid', 'true');

  const sheetWidth = page.getByLabel('Width (mm)').first();
  await sheetWidth.fill('1001');
  await sheetWidth.press('Enter');
  await expect(sheetWidth).toHaveValue('210');
  await page.getByRole('button', { name: 'Photo actions' }).click();
  await page.getByRole('menuitem', { name: /Duplicate/ }).click();
  const copies = page.getByLabel('Copies', { exact: true });
  await copies.fill('1');
  await page.getByRole('button', { name: 'Auto Arrange', exact: true }).click();
  await expect(photos).toHaveCount(2);
  await copies.fill('20');
  await page.getByRole('button', { name: 'Auto Arrange', exact: true }).click();
  await page.getByRole('tab', { name: 'Page 2', exact: true }).click();
  await expect(canvas.locator('button[aria-pressed="true"]')).toHaveCount(1);
  await expect(canvas.getByRole('button', { name: 'Resize handle nw' })).toBeVisible();
  const originalPage2Count = await photos.count();
  await page.getByRole('button', { name: 'Fill Page', exact: true }).click();
  expect(await photos.count()).toBeGreaterThanOrEqual(originalPage2Count);

  await saveAndClose(page, getSaved);
  const saved = getSaved()!;
  expect(saved.canvas.pageCount).toBe(2);
  expect(saved.canvas.spacingMm).toBe(3);
  expect(saved.items.filter((item) => item.pageIndex === 0)).toHaveLength(12);
  expect(saved.items.every((item) => item.widthMm === 88 && item.heightMm === 44)).toBe(true);
});

test('brush strokes map to the visible source after rotating, zooming and filling the print frame', async ({
  page,
}) => {
  const { getSaved } = await setupEditor(page, 96, 48);
  await page.getByRole('slider', { name: 'Rotate', exact: true }).press('ArrowRight');
  await page.getByRole('slider', { name: 'Image zoom', exact: true }).press('End');
  await page.getByLabel('Image fit').selectOption('fill');
  await page.getByRole('button', { name: /Background Removal & Color/ }).click();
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
  expect(photo?.transform.zoom).toBe(4);
});
