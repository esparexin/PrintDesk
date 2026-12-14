import { Types } from 'mongoose';
import { MembershipModel, SessionModel, ShopModel, StaffInvitationModel } from '../models/index.js';

/** Atomically soft-deletes a shop, deactivates memberships, revokes pending invites, and clears all active sessions. */
export async function executeSoftDeleteShopCascade(shopId: string, now: Date): Promise<boolean> {
  if (!Types.ObjectId.isValid(shopId)) return false;
  const shopObjId = new Types.ObjectId(shopId);
  const updated = await ShopModel.findOneAndUpdate(
    { _id: shopObjId, deletedAt: null },
    { $set: { deletedAt: now, isActive: false }, $unset: { logo: '' } },
    { returnDocument: 'after' },
  );
  if (!updated) return false;
  await Promise.all([
    MembershipModel.updateMany({ shopId: shopObjId }, { $set: { isActive: false } }),
    StaffInvitationModel.updateMany(
      { shopId: shopObjId, status: 'PENDING' },
      { $set: { status: 'REVOKED', revokedAt: now } },
    ),
    SessionModel.updateMany({ activeShopId: shopObjId }, { $set: { activeShopId: null } }),
  ]);
  return true;
}
