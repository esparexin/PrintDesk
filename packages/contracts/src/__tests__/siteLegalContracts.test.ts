import { describe, expect, it } from 'vitest';
import { UpdateSiteLegalSettingsSchema } from '../siteLegal.js';

function createPayload(overrides: Record<string, unknown> = {}) {
  const fields = [
    'policyVersion',
    'supportEmail',
    'supportPhone',
    'supportHours',
    'businessAddress',
    'entityName',
    'jurisdiction',
    'grievanceOfficerName',
    'grievanceOfficerDesignation',
    'grievanceOfficerEmail',
    'grievanceOfficerPhone',
    'gstNote',
    'refundPolicy',
    'privacyPolicyBody',
    'termsBody',
    'customerFileProtectionBody',
    'shopOperatorAgreementBody',
    'teluguSummaryBody',
  ];
  return {
    published: false,
    ...Object.fromEntries(fields.map((f) => [f, ''])),
    ...overrides,
  };
}

describe('site and legal settings contracts', () => {
  it('allows partial drafts when unpublished and normalizes blank strings to null', () => {
    const parsed = UpdateSiteLegalSettingsSchema.parse(
      createPayload({
        supportEmail: '   ',
        supportHours: 'Mon-Sat 9am-6pm',
        entityName: 'Palnadu.dev',
      }),
    );
    expect(parsed.supportEmail).toBeNull();
    expect(parsed.supportPhone).toBeNull();
    expect(parsed.grievanceOfficerEmail).toBeNull();
    expect(parsed.supportHours).toBe('Mon-Sat 9am-6pm');
    expect(parsed.entityName).toBe('Palnadu.dev');
  });

  it('requires support email, entity, jurisdiction, grievance officer, privacy, and terms when publishing', () => {
    const failed = UpdateSiteLegalSettingsSchema.safeParse(
      createPayload({ published: true, entityName: 'Palnadu.dev' }),
    );
    expect(failed.success).toBe(false);

    const valid = UpdateSiteLegalSettingsSchema.parse({
      published: true,
      policyVersion: '2026.12.1',
      supportEmail: 'support@printdesk.example',
      supportPhone: '+91 9876543210',
      supportHours: 'Mon-Sat 9:00 AM - 6:00 PM IST',
      businessAddress: 'Guntur, Andhra Pradesh',
      entityName: 'Palnadu.dev',
      jurisdiction: 'Andhra Pradesh, India',
      grievanceOfficerName: 'Resident Grievance Officer',
      grievanceOfficerDesignation: 'Grievance Officer',
      grievanceOfficerEmail: 'grievance@printdesk.example',
      grievanceOfficerPhone: '+91 9876543211',
      gstNote: 'All listed subscription pricing is in INR.',
      refundPolicy: 'Paid periods remain active until expiry without prorated mid-cycle refunds.',
      privacyPolicyBody: 'Customer files are deleted on order expiry.',
      termsBody: 'Print shops must comply with applicable laws.',
      customerFileProtectionBody: 'Downloads remain off unless authorized by the customer.',
      shopOperatorAgreementBody: 'Operators must keep customer files confidential.',
      teluguSummaryBody: 'ఇది తెలుగు సారాంశం.',
    });
    expect(valid.published).toBe(true);
    expect(valid.supportEmail).toBe('support@printdesk.example');
    expect(valid.grievanceOfficerEmail).toBe('grievance@printdesk.example');
  });
});
