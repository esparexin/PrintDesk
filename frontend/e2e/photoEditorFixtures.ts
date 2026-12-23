import { expect, type Browser, type Locator, type Page } from '@playwright/test';
import type { CreateSavedLayoutInput, SavedLayoutDetailDto } from '@printdesk/contracts';
import { mockAppApiRoutes } from './fixtures';
import { mockQuadrantPngStream } from './quadrantPng';

export const canvasSurface = '[data-canvas-surface="true"]';

export function photoPlacement(page: Page) {
  return page.locator(canvasSurface).getByRole('button', { name: /^passport-photo.jpg/ });
}

export async function dragBy(page: Page, locator: Locator, dx: number, dy: number) {
  await locator.scrollIntoViewIfNeeded();
  const box = (await locator.boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + dx, cy + dy, { steps: 6 });
  await page.mouse.up();
}

export async function touchDragBy(page: Page, locator: Locator, dx: number, dy: number) {
  await locator.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center' }));
  const box = (await locator.boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y, id: 1 }],
  });
  for (let step = 1; step <= 4; step++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + (step * dx) / 4, y: y + (step * dy) / 4, id: 1 }],
    });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

export async function setupEditor(page: Page, sourceWidth = 64, sourceHeight = 64) {
  let saved: SavedLayoutDetailDto | null = null;
  await mockAppApiRoutes(page);
  await mockQuadrantPngStream(page, sourceWidth, sourceHeight);
  await page.route('**/layouts', async (route) => {
    if (route.request().method() !== 'POST') {
      return route.fulfill({ json: { items: saved ? [saved] : [] } });
    }
    const { name, canvas, items } = route.request().postDataJSON() as CreateSavedLayoutInput;
    const now = new Date().toISOString();
    saved = {
      id: 'lay_1',
      shopId: 'shop_1',
      orderId: 'ord_1',
      name,
      printStatus: 'PENDING_PRINT',
      pageCount: canvas.pageCount,
      itemsCount: items.length,
      lastPrintedAt: null,
      createdAt: now,
      updatedAt: now,
      canvas,
      items,
    };
    return route.fulfill({ status: 201, json: saved });
  });
  await page.route('**/layouts/lay_1', async (route) => {
    if (saved && route.request().method() === 'PATCH') {
      const { name, canvas, items } = route.request().postDataJSON() as CreateSavedLayoutInput;
      saved = { ...saved, name, canvas, items };
    }
    return route.fulfill({ json: saved });
  });
  await page.goto('/dashboard');
  const editBtn = page.getByRole('button', { name: 'Edit Selected (1)' });
  if (!(await editBtn.isVisible())) {
    await page
      .getByRole('button', { name: /PD-3001/ })
      .first()
      .click();
  }
  await editBtn.click();
  await expect(page.locator(canvasSurface)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resize handle nw', exact: true })).toBeVisible();
  return { getSaved: () => saved };
}

export async function saveAndClose(page: Page, getSaved: () => SavedLayoutDetailDto | null) {
  await page.getByRole('button', { name: 'Save & Close', exact: true }).click();
  await expect.poll(getSaved).not.toBeNull();
  return getSaved()!.items[0];
}

export async function withTouchEditor(browser: Browser, run: (page: Page) => Promise<void>) {
  const context = await browser.newContext({
    hasTouch: true,
    viewport: { width: 375, height: 812 },
  });
  try {
    await run(await context.newPage());
  } finally {
    await context.close();
  }
}
