export function escapeMongoRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildMongoTextSearchFilter(
  search: string | undefined,
  fields: readonly string[],
): Record<string, unknown> | null {
  const term = search?.trim() ?? '';
  if (!term) return null;
  const regex = { $regex: escapeMongoRegex(term), $options: 'i' };
  return { $or: fields.map((field) => ({ [field]: regex })) };
}

export async function queryPagedMongoDocs<TDoc>(input: {
  countDocuments: (filter: Record<string, unknown>) => Promise<number>;
  findPaged: (filter: Record<string, unknown>, skip: number, limit: number) => Promise<TDoc[]>;
  baseFilter?: Record<string, unknown>;
  search?: string | undefined;
  searchFields: readonly string[];
  page: number;
  limit: number;
}): Promise<{ items: TDoc[]; total: number }> {
  const textFilter = buildMongoTextSearchFilter(input.search, input.searchFields);
  const baseFilter = input.baseFilter ?? {};
  const hasBase = Object.keys(baseFilter).length > 0;
  const mongoFilter =
    hasBase && textFilter ? { $and: [baseFilter, textFilter] } : (textFilter ?? baseFilter);
  const skip = (input.page - 1) * input.limit;
  const [total, items] = await Promise.all([
    input.countDocuments(mongoFilter),
    input.findPaged(mongoFilter, skip, input.limit),
  ]);
  return { items, total };
}
