import { PublicSiteLegalPage } from '../../components/marketing/PublicSiteLegalPage';
import { buildPublicPageMetadata } from '../../lib/seo/metadata';

export const generateMetadata = () => buildPublicPageMetadata('contact');

export default function ContactPage() {
  return <PublicSiteLegalPage kind="contact" />;
}
