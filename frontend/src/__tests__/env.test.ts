import { describe, expect, it } from 'vitest';
import { getPublicFrontendEnv } from '../lib/env.js';

describe('frontend public env', () => {
  it('allows empty build-time values and validates valid public URLs', () => {
    expect(getPublicFrontendEnv({})).toEqual({});
    expect(
      getPublicFrontendEnv({
        NEXT_PUBLIC_APP_URL: 'https://printdesk.vercel.app',
        NEXT_PUBLIC_API_BASE_URL: 'https://api.printdesk.onrender.com',
      }),
    ).toEqual({
      appUrl: 'https://printdesk.vercel.app',
      apiBaseUrl: 'https://api.printdesk.onrender.com',
    });
  });

  it('rejects invalid public URLs', () => {
    expect(() =>
      getPublicFrontendEnv({
        NEXT_PUBLIC_API_BASE_URL: 'ftp://invalid.example',
      }),
    ).toThrowError(/NEXT_PUBLIC_API_BASE_URL/);
  });
});
