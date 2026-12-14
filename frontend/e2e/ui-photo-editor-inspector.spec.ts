import { expect, test } from '@playwright/test';
import { expectMobileInputAndTouchCompliance, expectNoOverflowAndCleanA11y } from './fixtures';
import { canvasSurface, photoPlacement, setupEditor } from './photoEditorFixtures';

const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

test('supports inspector disclosure persistence, photo actions menu, context menu, and shortcuts', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await setupEditor(page);
  const canvas = page.locator(canvasSurface);
  const photos = canvas.locator('button[aria-pressed]');

  // Visible paper summary while collapsed; removed UI elements are absent.
  const paperToggle = page.getByRole('button', { name: /Paper Size/ });
  await expect(paperToggle).toContainText('A4 · 210×297 mm · 1 pg');
  await expect(paperToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('Keep at least one photo on the sheet.')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Photo actions' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Redo' })).toHaveCount(0);

  // Persistent Clear focus badge is removed; Flip H/V live inside Advanced geometry.
  await expect(page.getByRole('button', { name: 'Flip H' })).toHaveCount(0);
  await page.getByRole('button', { name: /Photo Enhancement/ }).click();
  await expect(page.getByText('Clear focus')).toHaveCount(0);

  // Session disclosure state is remembered across reload.
  await paperToggle.click();
  await expect(paperToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByLabel('Paper Sizes')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Auto Arrange' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Fill Page' })).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Edit Selected (1)' }).click();
  await expect(page.getByRole('button', { name: /Paper Size/ })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(page.getByRole('button', { name: /Photo Enhancement/ })).toHaveAttribute(
    'aria-expanded',
    'true',
  );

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

  // Canvas shortcuts copy, paste, duplicate, undo, and delete without affecting text inputs.
  await photoPlacement(page).focus();
  await page.keyboard.press(`${mod}+c`);
  await page.keyboard.press(`${mod}+v`);
  await expect(photos).toHaveCount(2);
  await page.keyboard.press(`${mod}+d`);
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

  // Compact crop actions appear only during active cropping and Cancel crop exits cleanly.
  await page.getByRole('button', { name: 'Crop photo' }).click();
  await expect(page.getByText('Cropping photo in place')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel crop', exact: true }).click();
  await expect(page.getByText('210×297 mm sheet')).toBeVisible();
});

test('keeps simplified inspector accessible with 44px mobile targets across tablet and mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 820, height: 900 });
  await setupEditor(page);
  await expectNoOverflowAndCleanA11y(page, 'photo-editor tablet 820px');

  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.getByRole('button', { name: 'Zoom in canvas' })).toBeVisible();
  await expectMobileInputAndTouchCompliance(page);
  await expectNoOverflowAndCleanA11y(page, 'photo-editor mobile 375px');
});
