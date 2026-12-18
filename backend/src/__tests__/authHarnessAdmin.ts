import {
  createAdminService,
  createPlatformOwnersService,
  createPlatformRbacService,
} from '../services/index.js';
import type { AdminRepository } from '../repositories/admin.repo.js';
import type { InMemoryAuthStore } from './inMemoryAuthRepo.js';
import type { createInMemoryPlatformRbacRepo } from './inMemoryPlatformRbacRepo.js';
import type { createInMemorySubscriptionPersistence } from './inMemorySubscriptionRepo.js';

export type CookieOverrides = {
  cookieSecure: boolean;
  cookieSameSite: 'lax' | 'strict' | 'none';
};

export function harnessAuthConfig(cookieOverrides?: CookieOverrides) {
  return {
    sessionSecret: 'test_secret_with_more_than_thirty_two_characters',
    sessionTtlDays: 7,
    otpExpiryMinutes: 10,
    otpMaxAttempts: 5,
    otpResendCooldownSeconds: 60,
    cookieSecure: cookieOverrides?.cookieSecure ?? false,
    cookieSameSite: cookieOverrides?.cookieSameSite ?? 'lax',
  };
}

export function createHarnessAdminWiring(input: {
  store: InMemoryAuthStore;
  adminRepos: AdminRepository;
  platformRbacRepos: ReturnType<typeof createInMemoryPlatformRbacRepo>;
  subscriptionPersistence: ReturnType<typeof createInMemorySubscriptionPersistence>;
  superAdminEmails: string[];
  isSuperAdminEmail: (email: string) => boolean;
  now: () => Date;
}) {
  return {
    adminService: createAdminService({
      adminRepos: input.adminRepos,
      planRepos: input.subscriptionPersistence.plans,
      subscriptionRepos: input.subscriptionPersistence.subscriptions,
      authRepos: input.store.authRepos,
      platformRbacRepos: input.platformRbacRepos,
      envSuperAdminEmails: input.superAdminEmails,
      isSuperAdminEmail: input.isSuperAdminEmail,
      now: input.now,
    }),
    platformRbacService: createPlatformRbacService({
      platformRbacRepos: input.platformRbacRepos,
      authRepos: input.store.authRepos,
      envSuperAdminEmails: input.superAdminEmails,
      now: input.now,
    }),
    platformOwnersService: createPlatformOwnersService({
      platformRbacRepos: input.platformRbacRepos,
      subscriptionRepos: input.subscriptionPersistence.subscriptions,
      authRepos: input.store.authRepos,
      isSuperAdminEmail: input.isSuperAdminEmail,
      now: input.now,
    }),
  };
}
