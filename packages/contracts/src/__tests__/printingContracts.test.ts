import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PRINT_PREFERENCES,
  PRINT_PAPER_SPEC,
  PRINT_POLICY,
  PrintPreferencesSchema,
  isDirectBrowserPreviewSupported,
  isOrderFileEligibleForPrint,
} from '../index.js';

describe('PrintDesk Phase 08 print contracts', () => {
  it('validates default and custom print preferences with strict copy limits', () => {
    expect(PrintPreferencesSchema.parse(DEFAULT_PRINT_PREFERENCES)).toEqual(
      DEFAULT_PRINT_PREFERENCES,
    );
    expect(PRINT_PAPER_SPEC.A4.cssPageSize).toBe('A4');
    expect(() =>
      PrintPreferencesSchema.parse({ ...DEFAULT_PRINT_PREFERENCES, copies: 0 }),
    ).toThrow();
    expect(() =>
      PrintPreferencesSchema.parse({
        ...DEFAULT_PRINT_PREFERENCES,
        copies: PRINT_POLICY.maxCopies + 1,
      }),
    ).toThrow();
  });

  it('enforces clean/unexpired gating and browser preview codec boundaries', () => {
    expect(
      isOrderFileEligibleForPrint({ mimeType: 'application/pdf', scanStatus: 'CLEAN' }, false),
    ).toBe(true);
    expect(
      isOrderFileEligibleForPrint({ mimeType: 'application/pdf', scanStatus: 'CLEAN' }, true),
    ).toBe(false);
    expect(
      isOrderFileEligibleForPrint({ mimeType: 'image/png', scanStatus: 'PENDING_SCAN' }, false),
    ).toBe(false);
    expect(
      isOrderFileEligibleForPrint({ mimeType: 'image/png', scanStatus: 'INFECTED' }, false),
    ).toBe(false);
    expect(isDirectBrowserPreviewSupported('application/pdf')).toBe(true);
    expect(isDirectBrowserPreviewSupported('image/png')).toBe(true);
    expect(isDirectBrowserPreviewSupported('image/tiff')).toBe(false);
    expect(isDirectBrowserPreviewSupported('image/heic')).toBe(false);
  });
});
