import mongoose, { type Model, type Schema } from 'mongoose';

/**
 * Registers or reuses a Mongoose model across hot reloads without duplicate registration errors.
 */
export function getOrCreateModel<TDoc>(name: string, schema: Schema<TDoc>): Model<TDoc> {
  const existing = mongoose.models[name] as Model<TDoc> | undefined;
  return existing ?? mongoose.model<TDoc>(name, schema);
}
