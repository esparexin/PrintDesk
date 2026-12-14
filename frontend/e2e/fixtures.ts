import AxeBuilder from '@axe-core/playwright';
import { AUTH_ROUTES, BILLING_ROUTES, ORDER_ROUTES, SHOP_ROUTES } from '@printdesk/contracts';
import { expect, type Page } from '@playwright/test';

const PNG_1X1_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const SAMPLE_PNG = Buffer.from(PNG_1X1_BASE64, 'base64');
const SAMPLE_PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'utf8');

export const VIEWPORT_WIDTHS = [320, 375, 768, 1024, 1280, 1440] as const;

export async function mockAppApiRoutes(
  page: Page,
  extraFiles: Array<Record<string, unknown>> = [],
) {
  const createdAt = '2026-12-13T09:00:00.000Z';
  const expiresAt = new Date(Date.now() + 3600_000 * 6).toISOString();
  const orderSummary = {
    id: 'ord_1',
    shopId: 'shop_1',
    orderNumber: 'PD-301',
    customerName: 'Ananya Sharma',
    status: 'RECEIVED',
    downloadAuthorized: true,
    downloadConsentUpdatedAt: createdAt,
    filesCount: 2 + extraFiles.length,
    storageCleanupStatus: 'NONE',
    uploadCompletedAt: createdAt,
    expiresAt,
    createdAt,
  };
  const orderDetail = {
    ...orderSummary,
    printInstructions: '2 glossy passport sheets, duplex PDF actual size',
    files: [
      {
        id: 'f_1',
        assetId: 'as_1',
        originalFilename: 'passport-photo.jpg',
        extension: 'jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 142_000,
        stage: 'originals',
        scanStatus: 'CLEAN',
        failureReason: null,
      },
      {
        id: 'f_2',
        assetId: 'as_2',
        originalFilename: 'brochure.pdf',
        extension: 'pdf',
        mimeType: 'application/pdf',
        sizeBytes: 245_000,
        stage: 'originals',
        scanStatus: 'VALIDATED',
        failureReason: null,
      },
      ...extraFiles,
    ],
  };

  await page.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const pathname = url.pathname;
    const json = (data: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });

    if (pathname === AUTH_ROUTES.me) {
      return json({
        authenticated: true,
        user: { id: 'usr_1', email: 'owner@sunrise.test', name: 'Asha' },
        activeShopId: 'shop_1',
        csrfToken: 'csrf-fixture-1',
        memberships: [
          {
            shopId: 'shop_1',
            shopName: 'Sunrise Print',
            shopSlug: 'sunrise-print',
            shopActive: true,
            role: 'OWNER',
          },
          {
            shopId: 'shop_2',
            shopName: 'Branch Two',
            shopSlug: 'branch-two',
            shopActive: true,
            role: 'OPERATOR',
          },
        ],
      });
    }
    if (pathname === SHOP_ROUTES.myInvitations) return json({ items: [] });
    if (pathname === BILLING_ROUTES.overview) {
      return json({
        subscription: null,
        plans: [
          {
            id: 'plan_1',
            code: 'pro-studio',
            name: 'Pro Studio',
            description: 'Up to 5 operator seats',
            status: 'PUBLISHED',
            currency: 'INR',
            monthlyPriceMinor: 49_900,
            yearlyPriceMinor: 499_900,
            maxShopsPerOwner: 1,
            maxStaffPerOwner: 5,
            publishedAt: createdAt,
            archivedAt: null,
            createdAt,
            updatedAt: createdAt,
          },
        ],
        payments: [],
        invoices: [],
        razorpayEnabled: true,
      });
    }
    if (pathname === SHOP_ROUTES.detail.replace(':shopId', 'shop_1')) {
      return json({
        id: 'shop_1',
        name: 'Sunrise Print',
        slug: 'sunrise-print',
        isActive: true,
        archivedAt: null,
        myRole: 'OWNER',
        members: [
          {
            memberId: 'mem_1',
            userId: 'usr_1',
            email: 'owner@sunrise.test',
            name: 'Asha',
            role: 'OWNER',
            joinedAt: createdAt,
          },
          {
            memberId: 'mem_2',
            userId: 'usr_2',
            email: 'staff@sunrise.test',
            name: 'Ravi',
            role: 'OPERATOR',
            joinedAt: createdAt,
          },
        ],
        createdAt,
      });
    }
    if (
      pathname.endsWith('/invitations') ||
      pathname.endsWith('/activity') ||
      pathname.endsWith('/layouts')
    ) {
      return json({ items: [], invitations: [], layouts: [], nextCursor: null });
    }
    if (pathname === ORDER_ROUTES.orderEventsSse.replace(':shopId', 'shop_1')) {
      return route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: 'event: connected\ndata: {"ok":true}\n\n',
      });
    }
    if (pathname === ORDER_ROUTES.listOrders.replace(':shopId', 'shop_1')) {
      return json({
        items: [orderSummary],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      });
    }
    if (
      pathname ===
      ORDER_ROUTES.orderDetail.replace(':shopId', 'shop_1').replace(':orderId', 'ord_1')
    ) {
      return json(orderDetail);
    }
    if (pathname.endsWith('/f_1/stream')) {
      return route.fulfill({ status: 200, contentType: 'image/png', body: SAMPLE_PNG });
    }
    if (pathname.endsWith('/f_2/stream')) {
      return route.fulfill({ status: 200, contentType: 'application/pdf', body: SAMPLE_PDF });
    }
    if (pathname === SHOP_ROUTES.publicBySlug.replace(':shopSlug', 'demo-shop')) {
      return json({
        name: 'Demo Print Counter',
        slug: 'demo-shop',
        isActive: true,
        archived: false,
      });
    }
    if (pathname === ORDER_ROUTES.trackOrder.replace(':trackingToken', 'demo-track-token')) {
      return json({
        orderNumber: 'PD-301',
        shopName: 'Sunrise Print',
        shopSlug: 'sunrise-print',
        status: 'IN_PROGRESS',
        submittedAt: createdAt,
        expiresAt,
        filesCount: 2 + extraFiles.length,
        downloadAuthorized: true,
        downloadConsentUpdatedAt: createdAt,
        files: [
          {
            id: 'f_1',
            originalFilename: 'passport-photo.jpg',
            sizeBytes: 142_000,
            scanStatus: 'CLEAN',
          },
        ],
      });
    }
    return json({ ok: true });
  });
}

export async function expectNoOverflowAndCleanA11y(page: Page, contextLabel: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, `Horizontal overflow on ${contextLabel}`).toBeLessThanOrEqual(0);
  const axe = await new AxeBuilder({ page }).analyze();
  const severe = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(severe, `Axe violations on ${contextLabel}: ${JSON.stringify(severe)}`).toEqual([]);
}

export async function expectMobileInputAndTouchCompliance(page: Page) {
  const issues = await page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('input, select, textarea')) {
      if (el.offsetParent === null) continue;
      if (
        el instanceof HTMLInputElement &&
        ['range', 'checkbox', 'file', 'hidden', 'color'].includes(el.type)
      ) {
        continue;
      }
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs < 16) out.push(`Input ${el.id || el.tagName} fontSize=${fs}px < 16px`);
    }
    for (const btn of document.querySelectorAll<HTMLElement>('button, a[class*="inline-flex"]')) {
      if (btn.offsetParent === null || btn.closest('[data-brand-footer]')) continue;
      const rect = btn.getBoundingClientRect();
      if (rect.height > 0 && rect.height < 42) {
        out.push(
          `Control "${btn.textContent?.trim() || btn.getAttribute('aria-label')}" height=${rect.height}px < 44px`,
        );
      }
    }
    return out;
  });
  expect(issues, `Mobile sizing issues: ${issues.join('; ')}`).toEqual([]);
}
