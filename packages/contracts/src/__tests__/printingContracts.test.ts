import { describe, expect, it } from 'vitest';
import { isDirectBrowserPreviewSupported, isOrderFileEligibleForPrint } from '../index.js';

describe('PrintDesk Phase 08 print contracts', () => {
  it('enforces clean/unexpired gating and browser preview codec boundaries', () => {
    expect(
      isOrderFileEligibleForPrint({ mimeType: 'application/pdf', scanStatus: 'VALIDATED' }, false),
    ).toBe(true);
    expect(
      isOrderFileEligibleForPrint({ mimeType: 'application/pdf', scanStatus: 'VALIDATED' }, true),
    ).toBe(false);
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
