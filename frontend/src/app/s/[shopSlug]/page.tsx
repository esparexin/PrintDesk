import { PublicShopClient } from '../../../components/storefront/PublicShopClient';

export const revalidate = 3600;

export default function PublicShopPage() {
  return <PublicShopClient />;
}
