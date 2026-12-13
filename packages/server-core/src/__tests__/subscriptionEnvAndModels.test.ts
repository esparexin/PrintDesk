import { describe, expect, it } from 'vitest';
import {
  createMongoSubscriptionPersistence,
  OwnerSubscriptionModel,
  parseAdminEnv,
  SubscriptionPlanModel,
} from '../index.js';

describe('Phase 10.4a server-core admin env and subscription persistence', () => {
  it('parses SUPER_ADMIN_EMAILS safely and rejects malformed entries', () => {
    const empty = parseAdminEnv({});
    expect(empty.superAdminEmails).toEqual([]);
    expect(empty.isSuperAdminEmail('admin@printdesk.test')).toBe(false);

    const valid = parseAdminEnv({
      SUPER_ADMIN_EMAILS: ' Admin@Palnadu.Dev , ops@palnadu.dev , admin@palnadu.dev ',
    });
    expect(valid.superAdminEmails).toEqual(['admin@palnadu.dev', 'ops@palnadu.dev']);
    expect(valid.isSuperAdminEmail('ADMIN@palnadu.dev')).toBe(true);
    expect(valid.isSuperAdminEmail('other@palnadu.dev')).toBe(false);

    expect(() => parseAdminEnv({ SUPER_ADMIN_EMAILS: 'not-an-email' })).toThrow();
  });

  it('registers subscription models and repository factories cleanly', () => {
    expect(SubscriptionPlanModel.modelName).toBe('SubscriptionPlan');
    expect(OwnerSubscriptionModel.modelName).toBe('OwnerSubscription');

    const persistence = createMongoSubscriptionPersistence();
    expect(typeof persistence.plans.create).toBe('function');
    expect(typeof persistence.plans.updateStatus).toBe('function');
    expect(typeof persistence.subscriptions.ensureTrialForOwner).toBe('function');
    expect(typeof persistence.subscriptions.updateForOwner).toBe('function');
  });
});
