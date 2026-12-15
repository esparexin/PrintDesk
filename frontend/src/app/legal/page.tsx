import { PublicSiteLegalPage } from '../../components/marketing/PublicSiteLegalPage';
import { buildPublicPageMetadata } from '../../lib/seo/metadata';

export const generateMetadata = () => buildPublicPageMetadata('legal');

export default function LegalCentrePage() {
  return <PublicSiteLegalPage kind="legal" />;
}
