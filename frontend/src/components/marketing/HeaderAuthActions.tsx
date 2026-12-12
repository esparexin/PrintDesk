'use client';

import { useEffect, useState } from 'react';
import { getAuthSession } from '../../lib/api/auth';
import { isApiConfigured } from '../../lib/apiClient';
import { AUTH_NAV_ROUTES } from '../../lib/site/navigation';
import { LinkButton } from '../ui/Button';

export function useOptionalAuthState(): boolean {
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    if (!isApiConfigured()) {
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const session = await getAuthSession();
        if (!cancelled && session.authenticated) {
          setAuthenticated(true);
        }
      } catch {
        // Keep public navigation functional if API session check is unavailable.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return authenticated;
}

/**
 * Renders Login / Register Free on desktop marketing header, switching to Open Dashboard when signed in.
 */
export function HeaderAuthActions() {
  const authenticated = useOptionalAuthState();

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
