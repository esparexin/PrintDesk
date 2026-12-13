import mongoose, { type Model, type Schema } from 'mongoose';

export function registerSharedModel<TDoc>(name: string, schema: Schema<TDoc>): Model<TDoc> {
  return (mongoose.models[name] as Model<TDoc> | undefined) ?? mongoose.model<TDoc>(name, schema);
}

export function isMongoDuplicateKey(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;
}

/** Converts nullable database values into `undefined` for non-nullable optional contract fields. */
export function nullToUndefined<T>(value: T | null | undefined): T | undefined {
  return value === null ? undefined : value;
}

/**
 * Strips `null` or `undefined` values from specified optional properties on repository records
 * so legacy DB `null` entries or explicit `undefined` keys never violate `.optional()` schemas.
 */
export function normalizeOptionalFields<
  TRecord extends object,
  const TKeys extends readonly (keyof TRecord)[],
>(record: TRecord, optionalKeys: TKeys): TRecord {
  const source = record as Record<PropertyKey, unknown>;
  let needsClone = false;
  for (const key of optionalKeys) {
    if (key in source && (source[key] === null || source[key] === undefined)) {
      needsClone = true;
      break;
    }
  }
  if (!needsClone) {
    return record;
  }
  const normalized: Record<PropertyKey, unknown> = { ...source };
  for (const key of optionalKeys) {
    if (normalized[key] === null || normalized[key] === undefined) {
      delete normalized[key];
    }
  }
  return normalized as TRecord;
}
