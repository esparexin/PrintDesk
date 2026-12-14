import { PublicSiteLegalPage } from '../../components/marketing/PublicSiteLegalPage';
import { buildPublicPageMetadata } from '../../lib/seo/metadata';

export const generateMetadata = () => buildPublicPageMetadata('terms');

export default function TermsPage() {
  return <PublicSiteLegalPage kind="terms" />;
}
