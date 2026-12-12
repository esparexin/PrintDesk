import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AUTH_ROUTES,
  SESSION_POLICY,
  buildPublicShopUrl,
  type AuthSessionResponse,
} from '@printdesk/contracts';
import { logoutSession, verifyOtp } from '../lib/api/auth';
import { createShop } from '../lib/api/shops';
import { ApiClientError, getClientCsrfToken, setClientCsrfToken } from '../lib/apiClient';
import { generateShopQrDataUrl, generateShopQrSvg } from '../lib/qr';

describe('frontend api client and local QR generation', () => {
  afterEach(() => {
    setClientCsrfToken(null);
    vi.unstubAllGlobals();
  });

  it('tracks CSRF tokens across login, mutations, errors, and logout with credentials included', async () => {
    const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
    const sessionPayload: AuthSessionResponse = {
      authenticated: true,
      user: { id: 'u1', email: 'owner@shop.test', name: null },
      activeShopId: null,
      memberships: [],
      csrfToken: 'csrf_token_value',
    };

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, init });
      if (url.endsWith(AUTH_ROUTES.verifyOtp)) {
        return new Response(JSON.stringify(sessionPayload), { status: 200 });
      }
      if (url.endsWith('/api/v1/shops')) {
        return new Response(
          JSON.stringify({ code: 'CONFLICT', message: 'A shop with this slug already exists' }),
          { status: 409 },
        );
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    vi.stubGlobal('fetch', mockFetch);

    await verifyOtp({ email: 'owner@shop.test', code: '123456' });
    expect(getClientCsrfToken()).toBe('csrf_token_value');

    await expect(createShop({ name: 'Test Shop', slug: 'test-shop' })).rejects.toBeInstanceOf(
      ApiClientError,
    );

    const shopCallHeaders = calls[1]?.init?.headers as Record<string, string>;
    expect(calls[1]?.init?.credentials).toBe('include');
    expect(shopCallHeaders[SESSION_POLICY.csrfHeaderName]).toBe('csrf_token_value');

    await logoutSession();
    expect(getClientCsrfToken()).toBeNull();
  });

  it('generates PNG data URLs and SVG markup locally without calling external services', async () => {
    const targetUrl = buildPublicShopUrl('https://printdesk.example', 'sunrise-print');
    const dataUrl = await generateShopQrDataUrl(targetUrl);
    const svg = await generateShopQrSvg(targetUrl);

    expect(targetUrl).toBe('https://printdesk.example/s/sunrise-print');
    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);
    expect(svg).toContain('<svg');
    expect(svg).toContain('</svg>');
  });
});
