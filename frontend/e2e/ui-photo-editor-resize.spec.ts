import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  canvasSurface,
  dragBy,
  photoPlacement,
  setupEditor,
  touchDragBy,
  saveAndClose,
  withTouchEditor,
} from './photoEditorFixtures';
import { installPrintSpy } from './printSpy';

const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

function resizeHandle(page: Page, handle: string) {
  return page.getByRole('button', { name: `Resize handle ${handle}`, exact: true });
}

async function enterDimension(page: Page, label: string, mm: string) {
  const input = page.getByLabel(label, { exact: true });
  await input.fill(mm);
  await input.press('Enter');
}

async function readRenderedPhoto(target: Locator) {
  return target.evaluate(async (element: HTMLCanvasElement | HTMLImageElement) => {
    let canvas: HTMLCanvasElement;
    if (element instanceof HTMLImageElement) {
      await element.decode();
      canvas = document.createElement('canvas');
      canvas.width = element.naturalWidth;
      canvas.height = element.naturalHeight;
      canvas.getContext('2d')!.drawImage(element, 0, 0);
    } else {
      canvas = element;
    }
    const { width, height } = canvas;
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height);
    let left = width;
    let right = -1;
    let top = height;
    let bottom = -1;
    const quadrants = [0, 0, 0, 0];
    let edgeMarker = false;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = 4 * (y * width + x);
        const r = data[i]!;
        const g = data[i + 1]!;
        const b = data[i + 2]!;
        if (Math.max(r, g, b) - Math.min(r, g, b) < 110) continue;
        left = Math.min(x, left);
        right = Math.max(x, right);
        top = Math.min(y, top);
        bottom = Math.max(y, bottom);
        if (r > 180 && g < 70 && b > 180) edgeMarker = true;
        if (r > 180 && g < 70 && b < 70) quadrants[0]!++;
        if (g > 170 && r < 70) quadrants[1]!++;
        if (b > 180 && r < 70) quadrants[2]!++;
        if (r > 180 && g > 150 && b < 70) quadrants[3]!++;
      }
    }
    const guideOffset =
      4 * (Math.round((5 * height) / 297) * width + Math.round((3 * width) / 210));
    return {
      pixels: [width, height],
      rectMm: [
        Math.round((left * 210) / width),
        Math.round((top * 297) / height),
        Math.round(((right - left + 1) * 210) / width),
        Math.round(((bottom - top + 1) * 297) / height),
      ],
      edgeMarker,
      colors: quadrants.filter((count) => count > 0).length,
      guideGray: data[guideOffset],
    };
  });
}

test('proportional resizing grows the actual photo, and explicit Fit and Fill survive save, reopen and 300 DPI printing', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await installPrintSpy(page);
  const { getSaved } = await setupEditor(page, 96, 48);
  const canvas = page.locator(`${canvasSurface} canvas`);
  const box = async () => (await readRenderedPhoto(canvas)).rectMm;
  await expect.poll(box).toEqual([5, 5, 88, 44]);

  await expect(page.getByLabel('Lock resize aspect ratio')).toBeChecked();
  await enterDimension(page, 'Width (mm)', '120');
  await expect(page.getByLabel('Height (mm)')).toHaveValue('60');
  await expect.poll(box).toEqual([5, 5, 120, 60]);

  const se = resizeHandle(page, 'se');
  const sheet = (await canvas.boundingBox())!;
  await dragBy(page, se, (30 * sheet.width) / 210, (15 * sheet.height) / 297);
  await expect.poll(async () => (await box())[2]).toBeGreaterThan(145);
  await photoPlacement(page).focus();
  await page.keyboard.press(`${mod}+z`);
  await expect.poll(box).toEqual([5, 5, 120, 60]);
  for (let i = 0; i < 8; i++) await se.press('Shift+ArrowRight');
  await expect(page.getByLabel('Width (mm)')).toHaveValue('160');
  await expect(page.getByLabel('Height (mm)')).toHaveValue('80');
  await expect.poll(box).toEqual([5, 5, 160, 80]);

  await page.getByLabel('Lock resize aspect ratio').uncheck();
  await enterDimension(page, 'Width (mm)', '100');
  await enterDimension(page, 'Height (mm)', '200');
  await expect(page.getByLabel('Width (mm)')).toHaveValue('100');
  await expect(page.getByLabel('Height (mm)')).toHaveValue('200');
  const fit = page.getByLabel('Image fit', { exact: true });
  await expect(fit).toHaveValue('fit');
  await expect.poll(box).toEqual([5, 80, 100, 50]);
  expect(await readRenderedPhoto(canvas)).toMatchObject({ colors: 4, edgeMarker: true });
  expect((await readRenderedPhoto(canvas)).guideGray).toBeLessThan(240);

  await fit.selectOption('fill');
  await expect.poll(box).toEqual([5, 5, 100, 200]);
  expect(await readRenderedPhoto(canvas)).toMatchObject({ colors: 4, edgeMarker: false });
  await photoPlacement(page).focus();
  await page.keyboard.press(`${mod}+z`);
  await expect.poll(box).toEqual([5, 80, 100, 50]);
  await page.keyboard.press(`${mod}+Shift+z`);
  await expect.poll(box).toEqual([5, 5, 100, 200]);

  expect(await saveAndClose(page, getSaved)).toMatchObject({
    widthMm: 100,
    heightMm: 200,
    imageFit: 'fill',
    resizeAspectLocked: false,
    transform: { zoom: 1, crop: { x: 0, y: 0, width: 1, height: 1, aspectLocked: false } },
  });
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.getByLabel('Width (mm)')).toHaveValue('100');
  await expect(page.getByLabel('Height (mm)')).toHaveValue('200');
  await expect(fit).toHaveValue('fill');
  await expect.poll(box).toEqual([5, 5, 100, 200]);

  await page.getByRole('button', { name: 'Save & Print', exact: true }).click();
  await expect(page.getByText('Layout saved and print dialog opened.')).toBeVisible();
  const image = page
    .frameLocator('iframe[aria-hidden="true"]')
    .getByRole('img', { name: 'sheet-page-1.png' });
  await expect
    .poll(() => readRenderedPhoto(image))
    .toMatchObject({
      pixels: [2480, 3508],
      rectMm: [5, 5, 100, 200],
      colors: 4,
      edgeMarker: false,
    });
  expect((await readRenderedPhoto(image)).guideGray).toBeLessThan(240);
  const printMm = await image.evaluate((element) => {
    const { width, height } = getComputedStyle(element);
    return [width, height].map((px) => Math.round((Number.parseFloat(px) * 25.4) / 96));
  });
  expect(printMm).toEqual([210, 297]);
});

test('supports independent touch resizing of an edge and a corner', async ({ browser }) => {
  await withTouchEditor(browser, async (page) => {
    await setupEditor(page, 96, 48);
    await page.getByLabel('Lock resize aspect ratio').uncheck();
    await touchDragBy(page, resizeHandle(page, 'e'), 25, 10);
    await expect(page.getByLabel('Height (mm)')).toHaveValue('44');
    const width = Number(await page.getByLabel('Width (mm)').inputValue());
    expect(width).toBeGreaterThan(100);
    await touchDragBy(page, resizeHandle(page, 'se'), 15, 20);
    expect(Number(await page.getByLabel('Width (mm)').inputValue())).toBeGreaterThan(width);
    expect(Number(await page.getByLabel('Height (mm)').inputValue())).toBeGreaterThan(50);
  });
});
