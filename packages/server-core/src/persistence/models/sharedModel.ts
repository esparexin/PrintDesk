import mongoose, { type Model, type Schema } from 'mongoose';

export function registerSharedModel<TDoc>(name: string, schema: Schema<TDoc>): Model<TDoc> {
  return (mongoose.models[name] as Model<TDoc> | undefined) ?? mongoose.model<TDoc>(name, schema);
}

export function isMongoDuplicateKey(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;
}
