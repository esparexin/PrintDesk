import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError, apiRequest, toUiErrorMessage } from '../lib/apiClient';
import { parseApiResponse } from '../lib/apiErrors';

describe('frontend API error symmetry and Retry-After parsing', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('preserves structured fieldErrors, requestId, and Retry-After headers', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              code: 'VALIDATION_ERROR',
              message: 'Validation failed',
              requestId: 'req-99',
              fieldErrors: { 'address.pinCode': 'Enter a valid 6-digit PIN code' },
            }),
            { status: 400 },
          ),
      ),
    );
    const valErr = await apiRequest('/api/v1/shops/shop_1/profile', {
      method: 'PATCH',
      body: {},
    }).catch((err: unknown) => err);
    expect(valErr).toBeInstanceOf(ApiClientError);
    expect(valErr).toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      requestId: 'req-99',
      fieldErrors: { 'address.pinCode': 'Enter a valid 6-digit PIN code' },
    });

    const rateRes = new Response(
      JSON.stringify({ code: 'RATE_LIMITED', message: 'Too many requests' }),
      {
        status: 429,
        headers: { 'retry-after': '12' },
      },
    );
    const rateErr = await parseApiResponse(rateRes).catch((err: unknown) => err);
    expect(rateErr).toMatchObject({
      statusCode: 429,
      code: 'RATE_LIMITED',
      retryAfterSeconds: 12,
    });
    expect(toUiErrorMessage(rateErr)).toContain('12s');
  });

  it('maps non-JSON HTTP error fallbacks using shared contract codes', async () => {
    for (const [status, expectedCode] of [
      [405, 'METHOD_NOT_ALLOWED'],
      [413, 'PAYLOAD_TOO_LARGE'],
      [422, 'UNPROCESSABLE_ENTITY'],
      [502, 'BAD_GATEWAY'],
      [504, 'GATEWAY_TIMEOUT'],
    ] as const) {
      const fallbackErr = await parseApiResponse(new Response('', { status })).catch(
        (err: unknown) => err,
      );
      expect(fallbackErr).toMatchObject({ statusCode: status, code: expectedCode });
    }
  });
});
