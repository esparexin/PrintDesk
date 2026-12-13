import mongoose, { type Model, type Schema } from 'mongoose';

export const CHALLENGE_LIFECYCLE_FIELDS = {
  attempts: { type: Number, required: true, default: 0 },
  maxAttempts: { type: Number, required: true },
  expiresAt: { type: Date, required: true },
  consumedAt: { type: Date, default: null },
} as const;

/**
 * Registers or reuses a Mongoose model across hot reloads without duplicate registration errors.
 */
export function getOrCreateModel<TDoc>(name: string, schema: Schema<TDoc>): Model<TDoc> {
  const existing = mongoose.models[name] as Model<TDoc> | undefined;
  return existing ?? mongoose.model<TDoc>(name, schema);
}

/**
 * Atomically marks a single-use OTP or email-change challenge consumed when active and within attempt limits.
 */
export async function consumeChallengeAtomically<TDoc>(
  model: Model<TDoc>,
  id: string,
  now: Date,
): Promise<boolean> {
  if (!mongoose.Types.ObjectId.isValid(id)) return false;
  const updated = await model
    .findOneAndUpdate(
      {
        _id: id,
        consumedAt: null,
        expiresAt: { $gt: now },
        $expr: { $lt: ['$attempts', '$maxAttempts'] },
      } as never,
      { $set: { consumedAt: now } } as never,
      { returnDocument: 'after' },
    )
    .lean();
  return updated !== null;
}
