'use client';

import { RouteErrorFallback } from '../../components/ui/RouteErrorFallback';
import { AUTH_NAV_ROUTES } from '../../lib/site/navigation';

export default function AdminErrorPage(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteErrorFallback {...props} shell="workspace" loginHref={AUTH_NAV_ROUTES.adminLogin} />;
}
