import { expect, test } from '@playwright/test';
import { expectMobileInputAndTouchCompliance, expectNoOverflowAndCleanA11y } from './fixtures';
import { canvasSurface, photoPlacement, setupEditor } from './photoEditorFixtures';

const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

test('supports full-viewport layout, contextual tabs, sticky toolbar, context menu, and shortcuts', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await setupEditor(page);
  const canvas = page.locator(canvasSurface);
  const photos = canvas.locator('button[aria-pressed]');

  // Full-viewport workspace: no outer page scroll, no website footer, sticky header & toolbar.
  await expect(page.locator('[data-editor-workspace="full-viewport"]')).toBeVisible();
  await expect(page.locator('[data-editor-sticky-header="true"]')).toBeVisible();
  await expect(page.locator('[data-editor-sticky-toolbar="true"]')).toBeVisible();
  const scrollMetrics = await page.evaluate(() => ({
    docScrollHeight: document.documentElement.scrollHeight,
    innerHeight: window.innerHeight,
    canvasParentOverflowY: getComputedStyle(
      document.querySelector('[data-canvas-surface="true"]')!.parentElement!,
    ).overflowY,
  }));
  expect(scrollMetrics.docScrollHeight).toBeLessThanOrEqual(scrollMetrics.innerHeight);
  expect(scrollMetrics.canvasParentOverflowY).toBe('clip');

  // Centralized toolbar exposes Paper Sizes, Fit to Paper, Center, Align, Zoom, Fit View, and Pan.
  await expect(page.getByLabel('Paper Sizes')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fit to Paper' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Center', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Align', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fit View' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pan', exact: true })).toBeVisible();
  await expect(page.getByText('Keep at least one photo on the sheet.')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Photo actions' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Redo' })).toHaveCount(0);

  // Contextual tabs organize Transform, Enhancement, and Background; active tab persists in session.
  const transformTab = page.getByRole('tab', { name: 'Transform' });
  const enhancementTab = page.getByRole('tab', { name: 'Enhancement' });
  const backgroundTab = page.getByRole('tab', { name: 'Background' });
  await expect(transformTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: 'Flip H' })).toHaveCount(0);

  await enhancementTab.click();
  await expect(enhancementTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('slider', { name: 'Brightness' })).toBeVisible();
  await expect(page.getByText('Clear focus')).toHaveCount(0);

  await page.reload();
  await page.getByRole('button', { name: 'Edit Selected (1)' }).click();
  await expect(page.getByRole('tab', { name: 'Enhancement' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.getByRole('tab', { name: 'Transform' }).click();
  await expect(backgroundTab).toBeVisible();

  // Stacking controls hidden for single photo in right-click context menu.
  await photoPlacement(page).click({ button: 'right' });
  const singleMenu = page.getByRole('menu', { name: 'Photo context menu' });
  await expect(singleMenu.getByRole('menuitem', { name: 'Bring to front' })).toHaveCount(0);
  await expect(singleMenu.getByRole('menuitem', { name: /Remove/ })).toBeDisabled();
  await page.keyboard.press('Escape');

  // Shortcuts inside Layout name input stay native and do not copy/paste/delete sheet placements.
  const layoutName = page.getByLabel('Layout name');
  await layoutName.fill('Passport Copy');
  const shortcutsBypassed = await layoutName.evaluate((el) => {
    const events: boolean[] = [];
    const listen = (ev: KeyboardEvent) => events.push(ev.defaultPrevented);
    el.addEventListener('keydown', listen);
    for (const opts of [
      { key: 'c', ctrlKey: true, cancelable: true, bubbles: true },
      { key: 'v', ctrlKey: true, cancelable: true, bubbles: true },
      { key: 'Backspace', cancelable: true, bubbles: true },
    ]) {
      el.dispatchEvent(new KeyboardEvent('keydown', opts));
    }
    el.removeEventListener('keydown', listen);
    return events;
  });
  expect(shortcutsBypassed).toEqual([false, false, false]);
  await layoutName.press('Backspace');
  await expect(layoutName).toHaveValue('Passport Cop');
  await expect(photos).toHaveCount(1);

  // Canvas shortcuts select all, copy, paste, duplicate, cut, undo, and delete without affecting text inputs.
  await photoPlacement(page).focus();
  await page.keyboard.press(`${mod}+c`);
  await page.keyboard.press(`${mod}+v`);
  await expect(photos).toHaveCount(2);
  await page.keyboard.press(`${mod}+a`);
  await expect(photos.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(photos.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(photos.nth(0)).toHaveAttribute('aria-pressed', 'false');
  await expect(photos.nth(1)).toHaveAttribute('aria-pressed', 'false');

  // Marquee drag-selection rectangle selects both photos, and dragging one moves the group.
  const sheetBox = (await canvas.boundingBox())!;
  await page.mouse.move(sheetBox.x + sheetBox.width - 10, sheetBox.y + sheetBox.height - 10);
  await page.mouse.down();
  await page.mouse.move(sheetBox.x + 2, sheetBox.y + 2, { steps: 6 });
  await expect(page.locator(`${canvasSurface} [data-marquee-rect="true"]`)).toBeVisible();
  await page.mouse.up();
  await expect(photos.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(photos.nth(1)).toHaveAttribute('aria-pressed', 'true');

  const p0Before = (await photos.nth(0).boundingBox())!;
  const p1Before = (await photos.nth(1).boundingBox())!;
  await page.mouse.move(p1Before.x + p1Before.width / 2, p1Before.y + p1Before.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    p1Before.x + p1Before.width / 2 + 25,
    p1Before.y + p1Before.height / 2 + 15,
    { steps: 6 },
  );
  await page.mouse.up();
  expect((await photos.nth(0).boundingBox())!.x).toBeGreaterThan(p0Before.x + 15);
  expect((await photos.nth(1).boundingBox())!.x).toBeGreaterThan(p1Before.x + 15);

  await photoPlacement(page).last().click();
  await page.keyboard.press(`${mod}+d`);
  await expect(photos).toHaveCount(3);
  await page.keyboard.press(`${mod}+x`);
  await expect(photos).toHaveCount(2);
  await page.keyboard.press(`${mod}+z`);
  await expect(photos).toHaveCount(3);
  await page.keyboard.press(`${mod}+z`);
  await expect(photos).toHaveCount(2);

  await photoPlacement(page).last().click({ button: 'right' });
  const ctxMenu = page.getByRole('menu', { name: 'Photo context menu' });
  await expect(ctxMenu.getByRole('menuitem', { name: 'Bring to front' })).toBeVisible();
  await expect(ctxMenu.getByRole('menuitem', { name: /^Undo/ })).toBeEnabled();
  await ctxMenu.getByRole('menuitem', { name: /Remove/ }).click();
  await expect(photos).toHaveCount(1);
  await page.keyboard.press('Delete');
  await expect(page.getByText('At least one photo must stay on the sheet.')).toBeVisible();
  await expect(photos).toHaveCount(1);

  // Global arrow keys move selected photo without interfering with range sliders.
  const beforeMove = (await photoPlacement(page).boundingBox())!;
  await page.getByRole('button', { name: 'Zoom in canvas' }).focus();
  await page.keyboard.press('Shift+ArrowRight');
  expect((await photoPlacement(page).boundingBox())!.x).toBeGreaterThan(beforeMove.x + 5);
  const rotate = page.getByRole('slider', { name: 'Rotate', exact: true });
  await rotate.focus();
  const afterNudge = (await photoPlacement(page).boundingBox())!;
  await page.keyboard.press('ArrowRight');
  const afterRotate = (await photoPlacement(page).boundingBox())!;
  expect(afterRotate.x + afterRotate.width / 2).toBeCloseTo(afterNudge.x + afterNudge.width / 2, 1);
  await expect(rotate).toHaveValue('1');

  // Click-away applies crop and exits cleanly back to Transform controls.
  await page.getByRole('button', { name: 'Crop photo' }).click();
  await expect(page.getByText('Cropping photo in place')).toBeVisible();
  const cropBox = (await canvas.boundingBox())!;
  await canvas.click({ position: { x: Math.round(cropBox.width - 12), y: 40 } });
  await expect(page.getByText('Cropping photo in place')).toHaveCount(0);
  await expect(page.getByText('210×297 mm sheet')).toBeVisible();
});

test('keeps full-viewport editor accessible with 44px mobile targets across desktop, tablet, and mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await setupEditor(page);
  await expectNoOverflowAndCleanA11y(page, 'photo-editor desktop 1440px');

  await page.setViewportSize({ width: 820, height: 900 });
  await expectNoOverflowAndCleanA11y(page, 'photo-editor tablet 820px');

  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.getByRole('button', { name: 'Zoom in canvas' })).toBeVisible();
  await expectMobileInputAndTouchCompliance(page);
  await expectNoOverflowAndCleanA11y(page, 'photo-editor mobile 375px');
});
