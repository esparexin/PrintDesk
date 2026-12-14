import { PublicSiteLegalPage } from '../../components/marketing/PublicSiteLegalPage';
import { buildPublicPageMetadata } from '../../lib/seo/metadata';

export const generateMetadata = () => buildPublicPageMetadata('privacy');

export default function PrivacyPage() {
  return <PublicSiteLegalPage kind="privacy" />;
}
