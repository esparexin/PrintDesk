import type {
  PlatformAccessDto,
  PlatformRoleDto,
  PlatformRoleListResponse,
  PlatformStaffDto,
  PlatformStaffListResponse,
} from '@printdesk/contracts';
import type { AuthRepositories, PlatformRbacRepository } from '../repositories/index.js';
import { recordPlatformAudit } from './adminMappers.js';
import { createPlatformRolesActions } from './platformRolesActions.js';
import { createPlatformStaffActions } from './platformStaffActions.js';

export interface PlatformRbacServiceDeps {
  platformRbacRepos: PlatformRbacRepository;
  authRepos: Pick<AuthRepositories, 'findOrCreateUserByEmail' | 'updateUserName' | 'recordAudit'>;
  envSuperAdminEmails?: readonly string[];
  now?: () => Date;
}

export interface PlatformRbacService {
  listRoles(): Promise<PlatformRoleListResponse>;
  createRole(
    actorUserId: string,
    actorAccess: PlatformAccessDto | undefined,
    rawInput: unknown,
  ): Promise<PlatformRoleDto>;
  updateRole(
    roleId: string,
    actorUserId: string,
    actorAccess: PlatformAccessDto | undefined,
    rawInput: unknown,
  ): Promise<PlatformRoleDto>;
  deleteRole(
    roleId: string,
    actorUserId: string,
    actorAccess: PlatformAccessDto | undefined,
  ): Promise<{ deleted: true; roleId: string }>;
  listStaff(rawQuery: unknown): Promise<PlatformStaffListResponse>;
  onboardStaff(
    actorUserId: string,
    actorAccess: PlatformAccessDto | undefined,
    rawInput: unknown,
  ): Promise<PlatformStaffDto>;
  updateStaffRole(
    staffId: string,
    actorUserId: string,
    actorAccess: PlatformAccessDto | undefined,
    rawInput: unknown,
  ): Promise<PlatformStaffDto>;
  updateStaffStatus(
    staffId: string,
    actorUserId: string,
    actorAccess: PlatformAccessDto | undefined,
    rawInput: unknown,
  ): Promise<PlatformStaffDto>;
  removeStaff(
    staffId: string,
    actorUserId: string,
    actorAccess: PlatformAccessDto | undefined,
  ): Promise<{ removed: true; staffId: string }>;
}

/** Manages custom DB-backed platform roles, granular permissions, and internal staff onboarding. */
export function createPlatformRbacService(deps: PlatformRbacServiceDeps): PlatformRbacService {
  const now = deps.now ?? (() => new Date());
  const envEmails = (deps.envSuperAdminEmails ?? [])
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const audit = (
    actorUserId: string,
    actorAccess: PlatformAccessDto | undefined,
    action: string,
    targetType: 'PLATFORM_ROLE' | 'PLATFORM_STAFF',
    targetId: string,
  ) =>
    recordPlatformAudit(
      deps.authRepos,
      actorUserId,
      action,
      targetType,
      targetId,
      null,
      actorAccess?.roleKey ?? 'SUPER_ADMIN',
    );

  return {
    ...createPlatformRolesActions({ platformRbacRepos: deps.platformRbacRepos, now, audit }),
    ...createPlatformStaffActions({
      platformRbacRepos: deps.platformRbacRepos,
      authRepos: deps.authRepos,
      envEmails,
      now,
      audit,
    }),
  };
}
