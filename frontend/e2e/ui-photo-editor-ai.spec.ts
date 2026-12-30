import { expect, test } from '@playwright/test';
import { setupEditor } from './photoEditorFixtures';

const wasm = '**/vision_wasm_internal.wasm';
const segmenter = '**/selfie_segmenter.tflite';

test('cold WASM can take longer than the inference deadline, and backdrop changes reuse the mask', async ({
  page,
  context,
}) => {
  test.setTimeout(80_000);
  const assetPaths: string[] = [];
  context.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/vendor/mediapipe/')) assetPaths.push(path);
  });
  await context.route(wasm, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 27_000));
    await route.continue();
  });
  await setupEditor(page);
  await expect(page.getByRole('button', { name: 'Passport Face Align' })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Transform' }).click();
  await page.getByLabel('Photo Preset Sizes').selectOption('passport_35x45');
  await expect(page.getByRole('button', { name: 'Passport Face Align' })).toBeVisible();
  expect(assetPaths).toHaveLength(0);

  await page.getByRole('tab', { name: 'Background' }).click();
  const coldStart = performance.now();
  await page.getByRole('button', { name: 'transparent', exact: true }).click();
  await expect(page.getByText('Loading local photo tools…')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Refine edges' })).toBeVisible({ timeout: 50_000 });
  await page.getByRole('button', { name: 'Refine edges' }).click();
  await expect(page.getByLabel('Edge cutoff')).toBeVisible();
  expect(assetPaths.filter((path) => path.endsWith('selfie_segmenter.tflite'))).toHaveLength(1);

  const coldMs = Math.round(performance.now() - coldStart);
  const loadedAssets = assetPaths.length;
  const warmStart = performance.now();
  await page.getByRole('button', { name: 'solid', exact: true }).click();
  await expect(page.getByRole('button', { name: 'White', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sky Blue', exact: true })).toBeVisible();
  expect(assetPaths).toHaveLength(loadedAssets);
  console.log(
    `AI backdrop with 27 s WASM delay: ${coldMs} ms cold, ${Math.round(performance.now() - warmStart)} ms with cached mask`,
  );
});

test('cancels a cold request and retries a failed model through the same backdrop controls', async ({
  page,
  context,
}) => {
  await setupEditor(page);
  await page.getByRole('tab', { name: 'Background' }).click();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await context.route(wasm, async (route) => {
    await gate;
    await route.continue().catch(() => undefined);
  });
  await page.getByRole('button', { name: 'solid', exact: true }).click();
  await expect(page.getByText('Loading local photo tools…')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  release();
  await context.unroute(wasm);
  await expect(page.getByText('Cancelled local photo processing.')).toBeVisible();
  await expect(page.getByLabel('Edge cutoff')).toHaveCount(0);

  await context.route(segmenter, (route) => route.fulfill({ status: 503 }));
  await page.getByRole('button', { name: 'Remove Background', exact: true }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Could not load the local photo tools.' }),
  ).toBeVisible();
  await context.unroute(segmenter);
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.getByRole('button', { name: 'White', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Refine edges' }).click();
  await expect(page.getByRole('button', { name: 'Sky Blue', exact: true })).toBeVisible();

  await page.getByRole('tab', { name: 'Transform' }).click();
  await page.getByLabel('Photo Preset Sizes').selectOption('passport_35x45');
  await page.getByRole('button', { name: 'Passport Face Align', exact: true }).click();
  await expect(page.getByText('No face detected. Adjust the crop handles manually.')).toBeVisible();
});
