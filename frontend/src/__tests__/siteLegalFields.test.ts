import { describe, expect, it } from 'vitest';
import {
  EMPTY_SITE_LEGAL_FORM,
  SITE_LEGAL_SHORT_FIELDS,
  SITE_LEGAL_TEXTAREA_FIELDS,
} from '../lib/site/siteLegalFields';

describe('siteLegalFields metadata', () => {
  it('starts empty/unpublished without fabricated defaults and maps every field cleanly', () => {
    expect(EMPTY_SITE_LEGAL_FORM.published).toBe(false);
    expect(EMPTY_SITE_LEGAL_FORM.supportEmail).toBeNull();
    expect(EMPTY_SITE_LEGAL_FORM.privacyPolicyBody).toBeNull();

    const keys = [...SITE_LEGAL_SHORT_FIELDS, ...SITE_LEGAL_TEXTAREA_FIELDS].map((f) => f.key);
    expect(keys).toContain('supportEmail');
    expect(keys).toContain('entityName');
    expect(keys).toContain('privacyPolicyBody');
    expect(keys).toContain('termsBody');
    expect(new Set(keys).size).toBe(keys.length);
  });
});
