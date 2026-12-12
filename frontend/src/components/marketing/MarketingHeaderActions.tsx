'use client';

import { useAuthSession } from '../../hooks/useAuthSession';
import { HeaderAuthActions } from './HeaderAuthActions';
import { MobileNavDrawer } from './MobileNavDrawer';

/**
 * Shares one authoritative optional auth session state across desktop and mobile marketing header actions.
 */
export function MarketingHeaderActions() {
  const { session } = useAuthSession({ optional: true });
  const authenticated = Boolean(session?.authenticated);

  return (
    <div className="flex shrink-0 items-center gap-2">
      <div className="hidden sm:block">
        <HeaderAuthActions authenticated={authenticated} />
      </div>
      <MobileNavDrawer authenticated={authenticated} />
    </div>
  );
}
