import type { ShopAddressDto, ShopProfileDto } from '@printdesk/contracts';
import { normalizeOptionalFields } from '@printdesk/server-core';
import type { MembershipDocument, ShopDocument } from '../models/index.js';
import type { MembershipRecord, ShopRecord } from './interfaces.js';

export function mapMembershipDocument(doc: MembershipDocument): MembershipRecord {
  return {
    id: doc._id.toString(),
    shopId: doc.shopId.toString(),
    userId: doc.userId.toString(),
    role: doc.role,
    isActive: doc.isActive,
  };
}

const PROFILE_OPTIONAL_KEYS = [
  'businessOwnerName',
  'contactPhone',
  'businessEmail',
  'whatsappNumber',
] as const;

const ADDRESS_OPTIONAL_KEYS = [
  'addressLine1',
  'addressLine2',
  'city',
  'district',
  'state',
  'pinCode',
] as const;

/**
 * Normalizes a persisted Shop document into a ShopRecord, converting legacy `null` values on
 * optional profile/address fields to omitted keys (`undefined`) through shared repository helpers.
 */
export function mapShopDocument(doc: ShopDocument): ShopRecord {
  const rawAddress = doc.address
    ? normalizeOptionalFields(doc.address, ADDRESS_OPTIONAL_KEYS)
    : undefined;
  const address: ShopAddressDto | undefined =
    rawAddress && Object.keys(rawAddress).length > 0 ? rawAddress : undefined;

  const rawProfile = normalizeOptionalFields(
    {
      businessOwnerName: doc.businessOwnerName,
      contactPhone: doc.contactPhone,
      businessEmail: doc.businessEmail,
      whatsappNumber: doc.whatsappNumber,
      address,
    } as ShopProfileDto,
    [...PROFILE_OPTIONAL_KEYS, 'address'],
  );
  const profile = Object.keys(rawProfile).length > 0 ? rawProfile : undefined;

  return {
    id: doc._id.toString(),
    name: doc.name,
    slug: doc.slug,
    isActive: doc.isActive,
    archivedAt: doc.archivedAt ?? null,
    ...(doc.deletedAt ? { deletedAt: doc.deletedAt } : {}),
    ...(profile ? { profile } : {}),
    ...(doc.logo?.assetKey && doc.logo?.assetId
      ? {
          logo: {
            assetKey: doc.logo.assetKey,
            assetId: doc.logo.assetId,
            mimeType: doc.logo.mimeType,
            updatedAt: doc.logo.updatedAt,
          },
        }
      : {}),
    createdAt: doc.createdAt,
  };
}
