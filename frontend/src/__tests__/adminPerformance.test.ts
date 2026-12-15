import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminShopsPanel } from '../components/admin/AdminShopsPanel';
import { getAdminDashboard, listAdminShops } from '../lib/api/admin';
import { listAdminPayments } from '../lib/api/billing';

describe('Phase 02 Admin Dashboard search stability and request deduplication', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('deduplicates concurrent identical in-flight admin GETs without caching across completed calls', async () => {
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        calls += 1;
        if (String(input).includes('/dashboard')) {
          return Response.json({
            totalOwners: 1,
            totalShops: 1,
            activeShops: 1,
            totalStaff: 0,
            trialSubscriptions: 1,
            activeSubscriptions: 0,
            expiredSubscriptions: 0,
            publishedPlans: 0,
          });
        }
        return Response.json({
          items: [],
          pagination: { page: 1, limit: 15, total: 0, totalPages: 0 },
        });
      }),
    );

    const [d1, d2] = await Promise.all([getAdminDashboard(), getAdminDashboard()]);
    expect(d1.totalShops).toBe(1);
    expect(d2.totalShops).toBe(1);
    expect(calls).toBe(1);

    await Promise.all([
      listAdminShops({ page: 1, limit: 15, search: 'sun' }),
      listAdminShops({ page: 1, limit: 15, search: 'sun' }),
    ]);
    expect(calls).toBe(2);

    await Promise.all([
      listAdminPayments({ page: 1, limit: 15 }),
      listAdminPayments({ page: 1, limit: 15 }),
    ]);
    expect(calls).toBe(3);

    // Subsequent sequential call is not cached across completed requests.
    await getAdminDashboard();
    expect(calls).toBe(4);
  });

  it('keeps AdminShopsPanel search input mounted and enabled while background refreshes run', () => {
    const html = renderToStaticMarkup(
      createElement(AdminShopsPanel, {
        shops: [],
        pagination: { page: 1, limit: 15, total: 0, totalPages: 0 },
        search: 'sun',
        busy: true,
        onSearchChange: () => undefined,
        onPageChange: () => undefined,
        onToggleShop: async () => true,
        onToggleOwner: async () => true,
      }),
    );
    expect(html).toContain('type="search"');
    expect(html).toContain('value="sun"');
  });
});
