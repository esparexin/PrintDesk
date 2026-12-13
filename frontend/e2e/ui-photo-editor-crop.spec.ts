import { expect, test, type Locator, type Page } from '@playwright/test';
import { mockAppApiRoutes } from './fixtures';
import { buildQuadrantPng } from './quadrantPng';

async function dragBy(page: Page, locator: Locator, dx: number, dy: number) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Missing bounding box for drag target');
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + dx, cy + dy, { steps: 6 });
  await page.mouse.up();
}

async function setupEditor(page: Page) {
  let savedPayload: Record<string, unknown> | null = null;
  await mockAppApiRoutes(page);
  await page.route('**/f_1/stream', (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: buildQuadrantPng(64) }),
  );
  await page.route('**/layouts', async (route) => {
    if (route.request().method() === 'POST') {
      savedPayload = route.request().postDataJSON() as Record<string, unknown>;
      const now = new Date().toISOString();
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'lay_1',
          shopId: 'shop_1',
          orderId: 'ord_1',
          name: savedPayload.name ?? 'Sheet',
          printStatus: 'NOT_PRINTED',
          pageCount: 1,
          itemsCount: 1,
          lastPrintedAt: null,
          createdAt: now,
          updatedAt: now,
          canvas: savedPayload.canvas,
          items: savedPayload.items,
        }),
      });
    }
    return route.fallback();
  });
  await page.goto('/dashboard');
  const editBtn = page.getByRole('button', { name: 'Edit Selected (1)' });
  if (!(await editBtn.isVisible().catch(() => false))) {
    await page
      .getByRole('button', { name: /PD-301/ })
      .first()
      .click();
  }
  await editBtn.click();
  await expect(page.locator('[data-canvas-surface="true"]')).toBeVisible();
  await expect(page.getByRole('slider', { name: 'Crop handle nw', exact: true })).toBeVisible();
  return { getSaved: () => savedPayload };
}

async function samplePlacementCorners(page: Page) {
  return page.evaluate(() => {
    const surface = document.querySelector('[data-canvas-surface="true"]') as HTMLElement;
    const canvas = surface.querySelector('canvas') as HTMLCanvasElement;
    const placement = surface.querySelector(
      '[role="button"][aria-label*="passport-photo.jpg"]',
    ) as HTMLElement;
    const sRect = surface.getBoundingClientRect();
    const pRect = placement.getBoundingClientRect();
    const ctx = canvas.getContext('2d')!;
    const px = (nx: number, ny: number) => {
      const x = Math.round(
        ((pRect.left - sRect.left + pRect.width * nx) / sRect.width) * canvas.width,
      );
      const y = Math.round(
        ((pRect.top - sRect.top + pRect.height * ny) / sRect.height) * canvas.height,
      );
      const d = ctx.getImageData(
        Math.max(0, Math.min(canvas.width - 1, x)),
        Math.max(0, Math.min(canvas.height - 1, y)),
        1,
        1,
      ).data;
      return [d[0], d[1], d[2]] as const;
    };
    return {
      tl: px(0.15, 0.15),
      br: px(0.85, 0.85),
      rect: { x: pRect.left, y: pRect.top, w: pRect.width, h: pRect.height },
    };
  });
}

test.describe('Photo Editor manual crop, touch/keyboard, presets, and WYSIWYG output', () => {
  test('supports all 8 crop handles, center pan, placement move, undo, dimension typing, presets, and pixel output', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    const { getSaved } = await setupEditor(page);
    await expect.poll(async () => (await samplePlacementCorners(page)).tl[0]).toBeGreaterThan(170);

    // 1. Drag uncropped placement center moves photo placement cleanly
    const placement = page.locator('[role="button"][aria-label*="passport-photo.jpg"]');
    const beforeMove = (await placement.boundingBox())!;
    await dragBy(page, placement, 24, 18);
    const afterMove = (await placement.boundingBox())!;
    expect(afterMove.x).toBeGreaterThan(beforeMove.x + 10);
    await page.getByRole('button', { name: 'Undo' }).click();

    const handles: [string, number, number][] = [
      ['nw', 14, 14],
      ['n', 0, 8],
      ['ne', -12, 8],
      ['e', -12, 0],
      ['se', -10, -10],
      ['s', 0, -10],
      ['sw', 10, -10],
      ['w', 10, 0],
    ];
    for (const [h, dx, dy] of handles) {
      const slider = page.getByRole('slider', { name: `Crop handle ${h}`, exact: true });
      const b0 = (await placement.boundingBox())!;
      await dragBy(page, slider, dx, dy);
      const b1 = (await placement.boundingBox())!;
      expect(b1.width + b1.height).toBeLessThan(b0.width + b0.height);
    }

    await page.getByRole('slider', { name: 'Crop handle se', exact: true }).focus();
    const w0 = (await placement.boundingBox())!.width;
    await page.keyboard.press('ArrowLeft');
    expect((await placement.boundingBox())!.width).toBeLessThan(w0);

    const center = page.getByRole('slider', { name: 'Crop handle center', exact: true });
    const boxBeforePan = (await placement.boundingBox())!;
    await dragBy(page, center, -18, 0);
    expect((await placement.boundingBox())!.x).toBeLessThan(boxBeforePan.x - 10);
    await page.getByRole('button', { name: 'Undo' }).click();
    expect((await placement.boundingBox())!.x).toBeCloseTo(boxBeforePan.x, 1);

    await page.getByRole('button', { name: 'Reset' }).click();
    await dragBy(page, page.getByRole('slider', { name: 'Crop handle nw', exact: true }), 150, 150);
    await expect.poll(async () => (await samplePlacementCorners(page)).tl[1]).toBeGreaterThan(150);
    await page.getByRole('button', { name: 'Before / After' }).click();
    await expect.poll(async () => (await samplePlacementCorners(page)).tl[0]).toBeGreaterThan(170);
    await page.getByRole('button', { name: 'Showing Original' }).click();

    // 6. Preset atomic update + dimension typing + Save payload verification
    const presetSelect = page.getByLabel('Photo preset');
    await presetSelect.selectOption('passport_35x45');
    await expect(presetSelect).toHaveValue('passport_35x45');
    await expect(page.getByLabel('Lock crop aspect ratio')).toBeChecked();
    await page.getByLabel('Width (mm)').fill('25');
    await page.getByLabel('Width (mm)').press('Enter');
    await expect(page.getByText('Selected 25×45 mm')).toBeVisible();

    await page.getByRole('button', { name: 'Save & Close', exact: true }).click();
    await expect.poll(() => getSaved()).not.toBeNull();
    const items = (getSaved()!.items as Array<Record<string, unknown>>)[0]!;
    const crop = (items.transform as Record<string, unknown>).crop as Record<string, unknown>;
    expect(items.widthMm).toBe(25);
    expect(items.heightMm).toBe(45);
    expect(crop.presetId).toBe('passport_35x45');
    expect(crop.aspectLocked).toBe(true);
    expect(Number(crop.x)).toBeGreaterThan(0);
  });

  test('supports touch crop dragging on mobile viewport (375x812)', async ({ browser }) => {
    const context = await browser.newContext({
      hasTouch: true,
      viewport: { width: 375, height: 812 },
    });
    const page = await context.newPage();
    await setupEditor(page);
    const se = page.getByRole('slider', { name: 'Crop handle se', exact: true });
    await se.scrollIntoViewIfNeeded();
    const seBox = (await se.boundingBox())!;
    const placement = page.locator('[role="button"][aria-label*="passport-photo.jpg"]');
    const before = (await placement.boundingBox())!;
    const cdp = await context.newCDPSession(page);
    const sx = Math.round(seBox.x + seBox.width / 2);
    const sy = Math.round(seBox.y + seBox.height / 2);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: sx, y: sy, id: 1 }],
    });
    for (let s = 1; s <= 4; s++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: sx - s * 9, y: sy - s * 9, id: 1 }],
      });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

    const after = (await placement.boundingBox())!;
    expect(after.width).toBeLessThan(before.width - 10);
    expect(after.height).toBeLessThan(before.height - 10);
    await context.close();
  });
});
