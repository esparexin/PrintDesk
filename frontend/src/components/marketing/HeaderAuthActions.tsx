'use client';

import { AUTH_NAV_ROUTES } from '../../lib/site/navigation';
import { LinkButton } from '../ui/Button';

export interface HeaderAuthActionsProps {
  authenticated: boolean;
}

/**
 * Renders Login / Register Free on desktop marketing header, switching to Open Dashboard when signed in.
 */
export function HeaderAuthActions({ authenticated }: HeaderAuthActionsProps) {
  if (authenticated) {
    return (
      <LinkButton href={AUTH_NAV_ROUTES.dashboard} variant="primary">
        Open Dashboard
      </LinkButton>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <LinkButton href={AUTH_NAV_ROUTES.login} variant="secondary" className="px-3.5 text-sm">
        Login
      </LinkButton>
      <LinkButton href={AUTH_NAV_ROUTES.register} variant="primary" className="px-3.5 text-sm">
        Register Free
      </LinkButton>
    </div>
  );
}
