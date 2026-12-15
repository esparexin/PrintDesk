import { Types } from 'mongoose';
import {
  LegalAgreementAcceptanceModel,
  type LegalAgreementAcceptanceDocument,
} from './models/index.js';
import { isMongoDuplicateKey } from './models/sharedModel.js';
import type {
  LegalAgreementAcceptanceRecord,
  LegalAgreementAcceptanceRepository,
} from './legalAgreementInterfaces.js';

function mapAcceptance(doc: LegalAgreementAcceptanceDocument): LegalAgreementAcceptanceRecord {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    shopId: doc.shopId ? doc.shopId.toString() : null,
    role: doc.role,
    documentKey: doc.documentKey,
    version: doc.version,
    contentHash: doc.contentHash,
    acceptedAt: doc.acceptedAt,
  };
}

/** Creates MongoDB persistence for immutable, versioned user & shop legal agreement acceptances. */
export function createMongoLegalAgreementRepository(): LegalAgreementAcceptanceRepository {
  return {
    async listByUserScope(userId, shopId) {
      if (!Types.ObjectId.isValid(userId)) return [];
      const userObjId = new Types.ObjectId(userId);
      const shopFilter =
        shopId && Types.ObjectId.isValid(shopId)
          ? { $in: [new Types.ObjectId(shopId), null] }
          : null;
      const docs = await LegalAgreementAcceptanceModel.find({
        userId: userObjId,
        shopId: shopFilter,
      })
        .sort({ acceptedAt: -1 })
        .lean<LegalAgreementAcceptanceDocument[]>();
      return docs.map(mapAcceptance);
    },

    async recordAcceptances(inputs) {
      const results: LegalAgreementAcceptanceRecord[] = [];
      for (const item of inputs) {
        if (!Types.ObjectId.isValid(item.userId)) continue;
        if (item.shopId && !Types.ObjectId.isValid(item.shopId)) continue;
        const filter = {
          userId: new Types.ObjectId(item.userId),
          shopId: item.shopId ? new Types.ObjectId(item.shopId) : null,
          role: item.role,
          documentKey: item.documentKey,
          version: item.version,
          contentHash: item.contentHash,
        };
        let doc: LegalAgreementAcceptanceDocument | null;
        try {
          doc = await LegalAgreementAcceptanceModel.findOneAndUpdate(
            filter,
            { $setOnInsert: { ...filter, acceptedAt: item.acceptedAt } },
            { upsert: true, returnDocument: 'after' },
          ).lean<LegalAgreementAcceptanceDocument | null>();
        } catch (err) {
          if (!isMongoDuplicateKey(err)) throw err;
          doc = await LegalAgreementAcceptanceModel.findOne(
            filter,
          ).lean<LegalAgreementAcceptanceDocument | null>();
        }
        if (doc) results.push(mapAcceptance(doc));
      }
      return results;
    },
  };
}
