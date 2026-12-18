import {
  UpdateSiteLegalSettingsSchema,
  type AdminSiteLegalDto,
  type PublicSiteLegalDto,
} from '@printdesk/contracts';
import {
  parseWithSchema,
  type SiteLegalSettingsFields,
  type SiteLegalSettingsRecord,
  type SiteLegalSettingsRepository,
} from '@printdesk/server-core';
import type { AuthRepositories } from '../repositories/interfaces.js';

export interface SiteLegalServiceDeps {
  siteLegalRepos: SiteLegalSettingsRepository;
  authRepos: Pick<AuthRepositories, 'recordAudit'>;
  now?: () => Date;
}

export interface SiteLegalService {
  getPublicSettings(): Promise<PublicSiteLegalDto>;
  getAdminSettings(): Promise<AdminSiteLegalDto>;
  updateAdminSettings(
    actorUserId: string,
    rawInput: unknown,
    actorRoleKey?: string,
  ): Promise<AdminSiteLegalDto>;
}

const EMPTY_FIELDS: SiteLegalSettingsFields = {
  published: false,
  policyVersion: null,
  supportEmail: null,
  supportPhone: null,
  supportHours: null,
  businessAddress: null,
  entityName: null,
  jurisdiction: null,
  grievanceOfficerName: null,
  grievanceOfficerDesignation: null,
  grievanceOfficerEmail: null,
  grievanceOfficerPhone: null,
  gstNote: null,
  refundPolicy: null,
  privacyPolicyBody: null,
  termsBody: null,
  customerFileProtectionBody: null,
  shopOperatorAgreementBody: null,
  teluguSummaryBody: null,
};

function pickSiteLegalFields(record: SiteLegalSettingsRecord): SiteLegalSettingsFields {
  return {
    published: record.published,
    policyVersion: record.policyVersion,
    supportEmail: record.supportEmail,
    supportPhone: record.supportPhone,
    supportHours: record.supportHours,
    businessAddress: record.businessAddress,
    entityName: record.entityName,
    jurisdiction: record.jurisdiction,
    grievanceOfficerName: record.grievanceOfficerName,
    grievanceOfficerDesignation: record.grievanceOfficerDesignation,
    grievanceOfficerEmail: record.grievanceOfficerEmail,
    grievanceOfficerPhone: record.grievanceOfficerPhone,
    gstNote: record.gstNote,
    refundPolicy: record.refundPolicy,
    privacyPolicyBody: record.privacyPolicyBody,
    termsBody: record.termsBody,
    customerFileProtectionBody: record.customerFileProtectionBody,
    shopOperatorAgreementBody: record.shopOperatorAgreementBody,
    teluguSummaryBody: record.teluguSummaryBody,
  };
}

function toAdminDto(record: SiteLegalSettingsRecord | null): AdminSiteLegalDto {
  if (!record) {
    return { ...EMPTY_FIELDS, publishedAt: null, updatedAt: null };
  }
  return {
    ...pickSiteLegalFields(record),
    publishedAt: record.publishedAt ? record.publishedAt.toISOString() : null,
    updatedAt: record.updatedAt.toISOString(),
  };
}

/** Coordinates Super Admin site contact/legal settings and non-leaking public visibility. */
export function createSiteLegalService(deps: SiteLegalServiceDeps): SiteLegalService {
  const now = deps.now ?? (() => new Date());

  return {
    async getPublicSettings() {
      const record = await deps.siteLegalRepos.findDefault();
      if (!record || !record.published) {
        return { ...EMPTY_FIELDS, updatedAt: null };
      }
      return {
        ...pickSiteLegalFields(record),
        updatedAt: record.updatedAt.toISOString(),
      };
    },

    async getAdminSettings() {
      return toAdminDto(await deps.siteLegalRepos.findDefault());
    },

    async updateAdminSettings(actorUserId, rawInput, actorRoleKey = 'SUPER_ADMIN') {
      const input = parseWithSchema(UpdateSiteLegalSettingsSchema, rawInput);
      const updated = await deps.siteLegalRepos.upsertDefault({
        ...input,
        actorUserId,
        now: now(),
      });
      await deps.authRepos.recordAudit({
        actorUserId,
        actorRole: actorRoleKey,
        actorScope: 'PLATFORM',
        action: input.published ? 'ADMIN_SITE_LEGAL_PUBLISHED' : 'ADMIN_SITE_LEGAL_SAVED',
        targetType: 'SITE_LEGAL_SETTINGS',
        targetId: 'default',
      });
      return toAdminDto(updated);
    },
  };
}
