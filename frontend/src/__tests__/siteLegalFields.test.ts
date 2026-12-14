import { describe, expect, it } from 'vitest';
import {
  EMPTY_SITE_LEGAL_FORM,
  mergeSiteLegalStarterDraft,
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

  it('fills factual PrintDesk starter draft only for empty fields without auto-publishing or faking contacts', () => {
    const merged = mergeSiteLegalStarterDraft({
      ...EMPTY_SITE_LEGAL_FORM,
      supportEmail: 'owner@example.com',
      entityName: 'Custom Entity',
    });
    expect(merged.published).toBe(false);
    expect(merged.supportEmail).toBe('owner@example.com');
    expect(merged.entityName).toBe('Custom Entity');
    expect(merged.supportPhone).toBeNull();
    expect(merged.privacyPolicyBody).toContain('verified storage deletion');
    expect(merged.termsBody).toContain('30-day free trial');
  });
});
