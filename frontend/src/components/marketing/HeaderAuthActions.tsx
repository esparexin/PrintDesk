'use client';

import { useEffect, useState } from 'react';
import { getAuthSession } from '../../lib/api/auth';
import { getPublicFrontendEnv } from '../../lib/env';
import { AUTH_NAV_ROUTES } from '../../lib/site/navigation';
import { LinkButton } from '../ui/Button';

export function useOptionalAuthState(): boolean {
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    const { apiBaseUrl } = getPublicFrontendEnv();
    if (!apiBaseUrl) {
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
    <div className="flex items-center gap-2.5">
      <LinkButton href={AUTH_NAV_ROUTES.login} variant="secondary">
        Login
      </LinkButton>
      <LinkButton href={AUTH_NAV_ROUTES.register} variant="primary">
        Register Free
      </LinkButton>
    </div>
  );
}
