import { expect, test, type Download } from '@playwright/test';
import { AUTH_ROUTES, SHOP_ROUTES } from '@printdesk/contracts';
import {
  expectMobileInputAndTouchCompliance,
  expectNoOverflowAndCleanA11y,
  mockAppApiRoutes,
} from './fixtures';
import { buildFixtureAuthMe, buildFixtureShopDetail } from './mockApiData';

async function readDownloadBytes(download: Download): Promise<Uint8Array> {
  const stream = await download.createReadStream();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of stream) {
    const part = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
    chunks.push(part);
    total += part.byteLength;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of chunks) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

function parsePngDimensionsAndPhys(bytes: Uint8Array): {
  width: number;
  height: number;
  xPpm: number | null;
  yPpm: number | null;
} {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  let offset = 8;
  let xPpm: number | null = null;
  let yPpm: number | null = null;
  while (offset + 12 <= bytes.length) {
    const len = view.getUint32(offset, false);
    const type = String.fromCharCode(
      bytes[offset + 4]!,
      bytes[offset + 5]!,
      bytes[offset + 6]!,
      bytes[offset + 7]!,
    );
    if (type === 'pHYs' && len === 9) {
      xPpm = view.getUint32(offset + 8, false);
      yPpm = view.getUint32(offset + 12, false);
      break;
    }
    offset += 12 + len;
  }
  return { width, height, xPpm, yPpm };
}

test.describe('Customizable Telugu Shop QR Poster', () => {
  test('lazy-loads poster assets, supports all themes/sizes/formats, prevents stale shop state, and passes a11y', async ({
    page,
    context,
  }) => {
    const posterAssetRequests: string[] = [];
    context.on('request', (req) => {
      const pathname = new URL(req.url()).pathname;
      if (pathname.includes('/fonts/noto-sans-telugu/') || pathname.includes('palnadu-logo.png')) {
        posterAssetRequests.push(pathname);
      }
    });

    await mockAppApiRoutes(page);
    const createdAt = '2026-12-13T09:00:00.000Z';
    await page.route(`**${AUTH_ROUTES.selectShop}`, async (route) => {
      const body = route.request().postDataJSON() as { shopId?: string };
      const me = buildFixtureAuthMe();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...me, activeShopId: body?.shopId ?? 'shop_2' }),
      });
    });
    await page.route(SHOP_ROUTES.detail.replace(':shopId', 'shop_2'), async (route) => {
      const detail = buildFixtureShopDetail(createdAt);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...detail,
          id: 'shop_2',
          name: 'Branch Two Prints',
          slug: 'branch-two',
          myRole: 'OPERATOR',
        }),
      });
    });

    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/');
    await page.goto('/s/demo-shop');
    await page.goto('/dashboard');
    await page.getByRole('button', { name: 'Shop QR Code' }).click();
    await expect(page.getByRole('button', { name: 'Download PNG' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Download SVG' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible();

    expect(posterAssetRequests).toHaveLength(0);

    const captureShots = process.env['CAPTURE_POSTER_SHOTS'] === '1';
    if (captureShots) {
      await page.screenshot({ path: 'test-results/poster-shots/desktop-shop-qr-card.png' });
    }

    const openBtn = page.getByRole('button', { name: 'Customize Telugu Poster' });
    await openBtn.click();

    const dialog = page.getByRole('dialog', { name: 'Telugu Shop QR Poster' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Sunrise Print', { exact: true })).toBeVisible();
    await expect(dialog.getByText('ప్రింట్ కావాలా?')).toBeVisible();
    await expect(dialog.getByText('సులభంగా మీ ఫైల్స్ పంపండి!')).toBeVisible();
    await expect(dialog.getByText('ఇక్కడ స్కాన్ చేసి అప్‌లోడ్ చేయండి')).toBeVisible();
    await expect(dialog.getByText('అవసరం లేదు!', { exact: true })).toBeVisible();
    await expect(dialog.getByText('నంబర్ షేర్ చేయాల్సిన అవసరం లేదు!')).toBeVisible();
    await expect(dialog.getByText('Powered by')).toBeVisible();
    await expect(dialog.getByRole('img', { name: 'Palnadu.dev' })).toBeVisible();
    expect(posterAssetRequests.length).toBeGreaterThanOrEqual(2);

    await expectNoOverflowAndCleanA11y(page, 'poster modal desktop 1280px');

    if (captureShots) {
      await page.screenshot({ path: 'test-results/poster-shots/desktop-shop-qr-poster-modal.png' });
    }

    for (const [themeLabel, slugPart] of [
      ['Blue & Green', 'blue-green'],
      ['Green & Orange', 'green-orange'],
      ['Purple & Pink', 'purple-pink'],
      ['Black & White', 'black-white'],
    ] as const) {
      await dialog.getByRole('radio', { name: themeLabel }).click();
      if (captureShots) {
        await dialog
          .locator('[aria-label*="poster preview"]')
          .screenshot({ path: `test-results/poster-shots/theme-${slugPart}.png` });
      }
    }

    await dialog.getByRole('radio', { name: 'Blue & Green' }).click();
    const cases: Array<{ paper: 'A4' | 'A5'; format: 'PDF' | 'PNG' }> = [
      { paper: 'A4', format: 'PDF' },
      { paper: 'A5', format: 'PDF' },
      { paper: 'A4', format: 'PNG' },
      { paper: 'A5', format: 'PNG' },
    ];
    for (const item of cases) {
      await dialog.getByRole('tab', { name: item.paper }).click();
      await dialog.getByRole('tab', { name: item.format }).click();
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        dialog.getByRole('button', { name: /Download Poster/ }).click(),
      ]);
      const bytes = await readDownloadBytes(download);
      const filename = download.suggestedFilename();
      expect(filename).toContain(`sunrise-print-qr-poster-${item.paper.toLowerCase()}-blue-green`);
      if (item.format === 'PDF') {
        const text = new TextDecoder('latin1').decode(bytes);
        expect(text.startsWith('%PDF-1.4\n')).toBe(true);
        const expectedBox =
          item.paper === 'A4' ? '/MediaBox [0 0 595.28 841.89]' : '/MediaBox [0 0 419.53 595.28]';
        expect(text).toContain(expectedBox);
        expect(text.endsWith('%%EOF\n')).toBe(true);
      } else {
        const png = parsePngDimensionsAndPhys(bytes);
        expect(png.width).toBe(item.paper === 'A4' ? 2480 : 1748);
        expect(png.height).toBe(item.paper === 'A4' ? 3508 : 2480);
        expect(png.xPpm).toBe(11811);
        expect(png.yPpm).toBe(11811);
      }
      if (captureShots) {
        await download.saveAs(`test-results/poster-shots/${filename}`);
      }
    }

    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(openBtn).toBeFocused();

    await page.getByRole('combobox', { name: 'Active shop workspace' }).selectOption('shop_2');
    await expect(page.getByText('/s/branch-two')).toBeVisible();
    await openBtn.click();
    await expect(dialog.getByText('Branch Two Prints', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Sunrise Print', { exact: true })).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Close poster customizer' }).click();

    await page.setViewportSize({ width: 375, height: 812 });
    await openBtn.click();
    await expect(dialog).toBeVisible();
    await expectMobileInputAndTouchCompliance(page);
    await expectNoOverflowAndCleanA11y(page, 'poster modal mobile 375px');
    if (captureShots) {
      await page.screenshot({ path: 'test-results/poster-shots/mobile-shop-qr-poster-375.png' });
    }
    await page.setViewportSize({ width: 320, height: 740 });
    await expectNoOverflowAndCleanA11y(page, 'poster modal mobile 320px');
  });
});
