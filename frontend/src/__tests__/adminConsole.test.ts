import { describe, expect, it, vi } from 'vitest';
import { ADMIN_ROUTES, SESSION_POLICY } from '@printdesk/contracts';
import robots from '../app/robots';
import { getPlanTone, parseRupeesToMinor, toRupeesInput } from '../lib/adminFormatting';
import { formatDisplayTimestamp, formatInrFromMinor, getSubscriptionTone } from '../lib/formatting';
import { createAdminPlan, listAdminShops, updateAdminShopStatus } from '../lib/api/admin';
import { setClientCsrfToken } from '../lib/apiClient';
import { NON_INDEXABLE_ROUTE_PREFIXES } from '../lib/seo/config';
import { AUTH_NAV_ROUTES } from '../lib/site/navigation';

describe('Phase 10.4C frontend Super Admin formatting, SEO, and API client', () => {
  it('excludes /admin and /admin/login from search indexing and exposes admin routes', () => {
    expect(NON_INDEXABLE_ROUTE_PREFIXES).toContain('/admin');
    expect(AUTH_NAV_ROUTES.adminLogin).toBe('/admin/login');
    expect(AUTH_NAV_ROUTES.admin).toBe('/admin');

    const rules = robots().rules;
    const rule = Array.isArray(rules) ? rules[0] : rules;
    const disallowed = Array.isArray(rule?.disallow) ? rule.disallow : [rule?.disallow];
    expect(disallowed.some((entry) => entry === '/' || entry === '/admin')).toBe(true);
  });

  it('formats INR minor units cleanly and converts plan rupee inputs accurately', () => {
    expect(formatInrFromMinor(null)).toBe('Free Trial');
    expect(formatInrFromMinor(29900)).toContain('299');
    expect(toRupeesInput(49950)).toBe('499.5');
    expect(parseRupeesToMinor('499.5')).toBe(49950);
    expect(parseRupeesToMinor('0')).toBeNull();
    expect(parseRupeesToMinor('-10')).toBeNull();
    expect(parseRupeesToMinor('12.345')).toBeNull();
    expect(formatDisplayTimestamp(null)).toBe('—');
    expect(getSubscriptionTone('ACTIVE')).toBe('success');
    expect(getSubscriptionTone('TRIAL')).toBe('info');
    expect(getSubscriptionTone('EXPIRED')).toBe('danger');
    expect(getPlanTone('PUBLISHED')).toBe('success');
    expect(getPlanTone('DRAFT')).toBe('neutral');
    expect(getPlanTone('ARCHIVED')).toBe('warning');
  });

  it('calls centralized ADMIN_ROUTES with query params and CSRF headers on mutations', async () => {
    const now = '2026-12-12T00:00:00.000Z';
    const fetchSpy = vi.fn(async (url: RequestInfo | URL, _init?: RequestInit) => {
      const s = String(url);
      const body = s.includes('/plans')
        ? {
            id: 'plan_1',
            code: 'starter-inr',
            name: 'Starter Plan',
            description: 'Monthly plan',
            status: 'DRAFT',
            currency: 'INR',
            monthlyPriceMinor: 29900,
            yearlyPriceMinor: 299000,
            maxShopsPerOwner: 1,
            maxStaffPerOwner: 2,
            publishedAt: null,
            archivedAt: null,
            createdAt: now,
            updatedAt: now,
          }
        : s.includes('/status')
          ? {
              shopId: 'shop_123',
              shopName: 'Palnadu Print',
              shopSlug: 'palnadu-print',
              isActive: false,
              archivedAt: null,
              ownerUserId: 'usr_1',
              ownerEmail: 'owner@palnadu.dev',
              ownerName: null,
              ownerActive: true,
              staffCount: 1,
              subscriptionStatus: 'TRIAL',
              trialEndsAt: now,
              currentPeriodEnd: null,
              maxStaffPerOwner: 2,
              createdAt: now,
            }
          : { items: [], pagination: { page: 1, limit: 15, total: 0, totalPages: 0 } };
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
    setClientCsrfToken('csrf_admin_test_token');

    try {
      await listAdminShops({ page: 2, limit: 15, search: 'palnadu' });
      const [listUrl, listInit] = fetchSpy.mock.calls[0]!;
      expect(String(listUrl)).toContain(`${ADMIN_ROUTES.shops}?page=2&limit=15&search=palnadu`);
      expect(listInit?.credentials).toBe('include');

      await createAdminPlan({
        code: 'starter-inr',
        name: 'Starter Plan',
        description: 'Monthly plan',
        monthlyPriceMinor: 29900,
        yearlyPriceMinor: 299000,
        maxShopsPerOwner: 1,
        maxStaffPerOwner: 2,
      });
      const [createUrl, createInit] = fetchSpy.mock.calls[1]!;
      expect(String(createUrl)).toContain(ADMIN_ROUTES.plans);
      expect(createInit?.method).toBe('POST');
      expect((createInit?.headers as Record<string, string>)[SESSION_POLICY.csrfHeaderName]).toBe(
        'csrf_admin_test_token',
      );

      await updateAdminShopStatus('shop_123', { isActive: false });
      const [patchUrl, patchInit] = fetchSpy.mock.calls[2]!;
      expect(String(patchUrl)).toContain('/api/v1/admin/shops/shop_123/status');
      expect(patchInit?.method).toBe('PATCH');
    } finally {
      globalThis.fetch = originalFetch;
      setClientCsrfToken(null);
    }
  });
});
