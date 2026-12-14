export interface SiteLegalSettingsFields {
  published: boolean;
  policyVersion: string | null;
  supportEmail: string | null;
  supportPhone: string | null;
  supportHours: string | null;
  businessAddress: string | null;
  entityName: string | null;
  jurisdiction: string | null;
  grievanceOfficerName: string | null;
  grievanceOfficerDesignation: string | null;
  grievanceOfficerEmail: string | null;
  grievanceOfficerPhone: string | null;
  gstNote: string | null;
  refundPolicy: string | null;
  privacyPolicyBody: string | null;
  termsBody: string | null;
  customerFileProtectionBody: string | null;
  shopOperatorAgreementBody: string | null;
  teluguSummaryBody: string | null;
}

export interface SiteLegalSettingsRecord extends SiteLegalSettingsFields {
  id: string;
  publishedAt: Date | null;
  updatedByUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpsertSiteLegalSettingsInput extends SiteLegalSettingsFields {
  actorUserId: string;
  now: Date;
}

export interface SiteLegalSettingsRepository {
  findDefault(): Promise<SiteLegalSettingsRecord | null>;
  upsertDefault(input: UpsertSiteLegalSettingsInput): Promise<SiteLegalSettingsRecord>;
}
