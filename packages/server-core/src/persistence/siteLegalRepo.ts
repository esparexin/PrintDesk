import { Types } from 'mongoose';
import { SiteLegalSettingsModel, type SiteLegalSettingsDocument } from './models/index.js';
import type {
  SiteLegalSettingsRecord,
  SiteLegalSettingsRepository,
} from './siteLegalInterfaces.js';

function mapSiteLegalRecord(doc: SiteLegalSettingsDocument): SiteLegalSettingsRecord {
  return {
    id: doc._id.toString(),
    published: doc.published,
    policyVersion: doc.policyVersion ?? null,
    supportEmail: doc.supportEmail ?? null,
    supportPhone: doc.supportPhone ?? null,
    supportHours: doc.supportHours ?? null,
    businessAddress: doc.businessAddress ?? null,
    entityName: doc.entityName ?? null,
    jurisdiction: doc.jurisdiction ?? null,
    grievanceOfficerName: doc.grievanceOfficerName ?? null,
    grievanceOfficerDesignation: doc.grievanceOfficerDesignation ?? null,
    grievanceOfficerEmail: doc.grievanceOfficerEmail ?? null,
    grievanceOfficerPhone: doc.grievanceOfficerPhone ?? null,
    gstNote: doc.gstNote ?? null,
    refundPolicy: doc.refundPolicy ?? null,
    privacyPolicyBody: doc.privacyPolicyBody ?? null,
    termsBody: doc.termsBody ?? null,
    customerFileProtectionBody: doc.customerFileProtectionBody ?? null,
    shopOperatorAgreementBody: doc.shopOperatorAgreementBody ?? null,
    teluguSummaryBody: doc.teluguSummaryBody ?? null,
    publishedAt: doc.publishedAt ?? null,
    updatedByUserId: doc.updatedByUserId ? doc.updatedByUserId.toString() : null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/** Creates MongoDB persistence for Super Admin site & legal configuration. */
export function createMongoSiteLegalRepository(): SiteLegalSettingsRepository {
  return {
    async findDefault() {
      const doc = await SiteLegalSettingsModel.findOne({
        key: 'default',
      }).lean<SiteLegalSettingsDocument | null>();
      return doc ? mapSiteLegalRecord(doc) : null;
    },

    async upsertDefault(input) {
      const existing = await SiteLegalSettingsModel.findOne({ key: 'default' })
        .select('publishedAt')
        .lean<{ publishedAt: Date | null } | null>();
      const { actorUserId, now, ...fields } = input;
      const publishedAt = fields.published ? (existing?.publishedAt ?? now) : null;
      const doc = await SiteLegalSettingsModel.findOneAndUpdate(
        { key: 'default' },
        {
          $set: {
            ...fields,
            publishedAt,
            updatedByUserId: new Types.ObjectId(actorUserId),
          },
          $setOnInsert: { key: 'default' },
        },
        { upsert: true, returnDocument: 'after' },
      ).lean<SiteLegalSettingsDocument | null>();

      if (!doc) {
        throw new Error('Failed to persist site legal settings');
      }
      return mapSiteLegalRecord(doc);
    },
  };
}
