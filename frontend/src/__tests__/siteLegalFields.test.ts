import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LegalCentreView } from '../components/marketing/LegalCentreView';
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
    expect(keys).toContain('grievanceOfficerName');
    expect(keys).toContain('grievanceOfficerEmail');
    expect(keys).toContain('privacyPolicyBody');
    expect(keys).toContain('termsBody');
    expect(keys).toContain('customerFileProtectionBody');
    expect(keys).toContain('shopOperatorAgreementBody');
    expect(keys).toContain('teluguSummaryBody');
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
    expect(merged.grievanceOfficerEmail).toBeNull();
    expect(merged.privacyPolicyBody).toContain('version-aware verified deletion');
    expect(merged.privacyPolicyBody).toContain('Customers select an immutable expiry window');
    expect(merged.termsBody).toContain('30-day free trial');
    expect(merged.customerFileProtectionBody).toContain('Prohibited Shop & Staff Conduct');
    expect(merged.shopOperatorAgreementBody).toContain('Binding Confidentiality');
    expect(merged.teluguSummaryBody).toContain('తెలుగు సారాంశం');
  });

  it('renders LegalCentreView with consolidated policies, Grievance SLAs, and Telugu summary', () => {
    const draft = mergeSiteLegalStarterDraft(EMPTY_SITE_LEGAL_FORM);
    const html = renderToStaticMarkup(
      createElement(LegalCentreView, {
        settings: {
          ...draft,
          published: true,
          policyVersion: '2026.12.1',
          supportEmail: 'support@palnadu.example',
          jurisdiction: 'Andhra Pradesh, India',
          grievanceOfficerName: 'Kalyan',
          grievanceOfficerEmail: 'grievance@palnadu.example',
          updatedAt: '2026-12-14T10:00:00.000Z',
        },
      }),
    );
    expect(html).toContain('Version 2026.12.1');
    expect(html).toContain('Customer File Protection &amp; Browser Limitations');
    expect(html).toContain('Shop Owner &amp; Staff Confidentiality Agreement');
    expect(html).toContain('grievance@palnadu.example');
    expect(html).toContain('IT (Intermediary Guidelines) Rules, 2021');
    expect(html).toContain('తెలుగు సారాంశం');
  });
});
