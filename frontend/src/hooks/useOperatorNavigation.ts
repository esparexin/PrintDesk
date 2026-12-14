'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getVisibleOperatorMenus,
  OPERATOR_MENU_QUERY_PARAM,
  resolveOperatorMenuKey,
  type AuthSessionResponse,
  type MembershipSummaryDto,
  type OperatorMenuDefinition,
  type OperatorMenuKey,
} from '@printdesk/contracts';

function readSectionFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get(OPERATOR_MENU_QUERY_PARAM);
}

function writeSectionToUrl(section: OperatorMenuKey): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (url.searchParams.get(OPERATOR_MENU_QUERY_PARAM) === section) return;
  url.searchParams.set(OPERATOR_MENU_QUERY_PARAM, section);
  window.history.pushState(null, '', url.toString());
}

export interface OperatorNavigationState {
  activeMenu: OperatorMenuKey;
  visibleMenus: readonly OperatorMenuDefinition[];
  activeMembership: MembershipSummaryDto | null;
  selectMenu: (key: OperatorMenuKey) => void;
}

/** Coordinates role-authorized operator menus and browser URL section synchronization. */
export function useOperatorNavigation(
  session: AuthSessionResponse | null | undefined,
): OperatorNavigationState {
  const memberships = useMemo(() => session?.memberships ?? [], [session?.memberships]);
  const activeMembership = useMemo(
    () =>
      memberships.find((item) => item.shopId === session?.activeShopId) ?? memberships[0] ?? null,
    [memberships, session?.activeShopId],
  );
  const hasOwnedShop = useMemo(
    () => memberships.some((item) => item.role === 'OWNER'),
    [memberships],
  );

  const visibleMenus = useMemo(
    () =>
      getVisibleOperatorMenus({
        activeShopRole: activeMembership?.role ?? null,
        hasActiveShop: Boolean(activeMembership),
        hasOwnedShop,
      }),
    [activeMembership, hasOwnedShop],
  );

  const [requestedKey, setRequestedKey] = useState<string | null>(() => readSectionFromUrl());

  useEffect(() => {
    const onPopState = () => setRequestedKey(readSectionFromUrl());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const activeMenu = useMemo(
    () => resolveOperatorMenuKey(requestedKey, visibleMenus),
    [requestedKey, visibleMenus],
  );

  const selectMenu = useCallback(
    (key: OperatorMenuKey) => {
      const resolved = resolveOperatorMenuKey(key, visibleMenus);
      setRequestedKey(resolved);
      writeSectionToUrl(resolved);
    },
    [visibleMenus],
  );

  return {
    activeMenu,
    visibleMenus,
    activeMembership,
    selectMenu,
  };
}
