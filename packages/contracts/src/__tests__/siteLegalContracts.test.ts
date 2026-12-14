import { describe, expect, it } from 'vitest';
import { UpdateSiteLegalSettingsSchema } from '../siteLegal.js';

describe('site and legal settings contracts', () => {
  it('allows partial drafts when unpublished and normalizes blank strings to null', () => {
    const parsed = UpdateSiteLegalSettingsSchema.parse({
      published: false,
      supportEmail: '   ',
      supportPhone: '',
      supportHours: 'Mon-Sat 9am-6pm',
      businessAddress: '',
      entityName: 'Palnadu.dev',
      jurisdiction: '',
      gstNote: '',
      refundPolicy: '',
      privacyPolicyBody: '',
      termsBody: '',
    });
    expect(parsed.supportEmail).toBeNull();
    expect(parsed.supportPhone).toBeNull();
    expect(parsed.supportHours).toBe('Mon-Sat 9am-6pm');
    expect(parsed.entityName).toBe('Palnadu.dev');
  });

  it('requires support email, entity, jurisdiction, privacy, and terms when publishing', () => {
    const failed = UpdateSiteLegalSettingsSchema.safeParse({
      published: true,
      supportEmail: '',
      supportPhone: null,
      supportHours: null,
      businessAddress: null,
      entityName: 'Palnadu.dev',
      jurisdiction: null,
      gstNote: null,
      refundPolicy: null,
      privacyPolicyBody: '',
      termsBody: null,
    });
    expect(failed.success).toBe(false);

    const valid = UpdateSiteLegalSettingsSchema.parse({
      published: true,
      supportEmail: 'support@printdesk.example',
      supportPhone: '+91 9876543210',
      supportHours: 'Mon-Sat 9:00 AM - 6:00 PM IST',
      businessAddress: 'Guntur, Andhra Pradesh',
      entityName: 'Palnadu.dev',
      jurisdiction: 'Andhra Pradesh, India',
      gstNote: 'All listed subscription pricing is in INR.',
      refundPolicy: 'Paid periods remain active until expiry without prorated mid-cycle refunds.',
      privacyPolicyBody: 'Customer files are deleted on order expiry.',
      termsBody: 'Print shops must comply with applicable laws.',
    });
    expect(valid.published).toBe(true);
    expect(valid.supportEmail).toBe('support@printdesk.example');
  });
});
