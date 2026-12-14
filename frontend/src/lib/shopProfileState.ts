import {
  buildPublicShopLogoPath,
  extractShopLogoExtension,
  isAllowedShopLogoMimeType,
  SHOP_LOGO_POLICY,
  type ShopDetailDto,
  type ShopLogoMimeType,
  type UpdateShopProfileInput,
} from '@printdesk/contracts';
import { buildApiUrl } from './apiClient';

export function getPublicShopLogoUrl(shopSlug: string, assetId?: string): string {
  return buildApiUrl(buildPublicShopLogoPath(shopSlug, assetId));
}

export interface ShopProfileFormState {
  name: string;
  businessOwnerName: string;
  contactPhone: string;
  businessEmail: string;
  whatsappNumber: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
}

export type ShopProfileFieldKey = keyof ShopProfileFormState;

export interface ShopProfileFieldMeta {
  key: ShopProfileFieldKey;
  label: string;
  placeholder: string;
  type?: 'text' | 'email' | 'tel';
}

export const SHOP_BUSINESS_FIELDS: readonly ShopProfileFieldMeta[] = [
  { key: 'name', label: 'Shop name', placeholder: 'Sunrise Print Studio' },
  { key: 'businessOwnerName', label: 'Business owner name', placeholder: 'Owner full name' },
  {
    key: 'contactPhone',
    label: 'Business contact number',
    placeholder: '+91 98765 43210',
    type: 'tel',
  },
  {
    key: 'businessEmail',
    label: 'Business email address',
    placeholder: 'shop@example.com',
    type: 'email',
  },
  { key: 'whatsappNumber', label: 'WhatsApp number', placeholder: '+91 98765 43210', type: 'tel' },
];

export const SHOP_ADDRESS_FIELDS: readonly ShopProfileFieldMeta[] = [
  { key: 'addressLine1', label: 'Address line 1', placeholder: 'Door no, street name' },
  {
    key: 'addressLine2',
    label: 'Address line 2 / Landmark (optional)',
    placeholder: 'Near Clock Tower',
  },
  { key: 'city', label: 'City / Town', placeholder: 'Guntur' },
  { key: 'district', label: 'District', placeholder: 'Guntur' },
  { key: 'state', label: 'State', placeholder: 'Andhra Pradesh' },
  { key: 'pinCode', label: 'PIN code', placeholder: '522001' },
];

export function toShopProfileFormState(shop: ShopDetailDto): ShopProfileFormState {
  const p = shop.profile;
  const a = p?.address;
  return {
    name: shop.name,
    businessOwnerName: p?.businessOwnerName ?? '',
    contactPhone: p?.contactPhone ?? '',
    businessEmail: p?.businessEmail ?? '',
    whatsappNumber: p?.whatsappNumber ?? '',
    addressLine1: a?.addressLine1 ?? '',
    addressLine2: a?.addressLine2 ?? '',
    city: a?.city ?? '',
    district: a?.district ?? '',
    state: a?.state ?? '',
    pinCode: a?.pinCode ?? '',
  };
}

export function toUpdateShopProfileInput(form: ShopProfileFormState): UpdateShopProfileInput {
  return {
    name: form.name.trim(),
    businessOwnerName: form.businessOwnerName.trim(),
    contactPhone: form.contactPhone.trim(),
    businessEmail: form.businessEmail.trim(),
    whatsappNumber: form.whatsappNumber.trim(),
    address: {
      addressLine1: form.addressLine1.trim(),
      addressLine2: form.addressLine2.trim(),
      city: form.city.trim(),
      district: form.district.trim(),
      state: form.state.trim(),
      pinCode: form.pinCode.trim(),
    },
  };
}

export function validateShopLogoFile(
  file: File,
): { ok: true; mimeType: ShopLogoMimeType } | { ok: false; error: string } {
  const mimeType = file.type.trim().toLowerCase();
  const ext = extractShopLogoExtension(file.name);
  if (!ext || !isAllowedShopLogoMimeType(mimeType)) {
    return { ok: false, error: 'Choose a valid PNG, JPG, or WebP logo image.' };
  }
  if (file.size < SHOP_LOGO_POLICY.minBytes || file.size > SHOP_LOGO_POLICY.maxFileSizeBytes) {
    return { ok: false, error: 'Shop logo must be 2 MB or smaller.' };
  }
  return { ok: true, mimeType };
}
