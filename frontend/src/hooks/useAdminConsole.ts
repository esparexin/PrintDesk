'use client';

import { useCallback, useState } from 'react';
import type {
  AdminActivityItemDto,
  AdminDashboardSummaryDto,
  AdminShopRowDto,
  OwnerSubscriptionDto,
  PlatformConsoleTabKey,
  SubscriptionPlanDto,
} from '@printdesk/contracts';
import {
  getAdminDashboard,
  listAdminActivity,
  listAdminPlans,
  listAdminShops,
  listAdminSubscriptions,
} from '../lib/api/admin';
import { useAbortableLoad } from './useAsyncMutation';
import { usePagedSearchList } from './useDebouncedValue';

export type AdminPlansSubView = 'catalog' | 'subscriptions';

/**
 * Coordinates Super Admin console tab state, debounced search/pagination, and cancellable API reads.
 */
export function useAdminConsole(enabled: boolean) {
  const [tab, setTab] = useState<PlatformConsoleTabKey>('overview');
  const [plansSubView, setPlansSubView] = useState<AdminPlansSubView>('catalog');
  const [dashboard, setDashboard] = useState<AdminDashboardSummaryDto | null>(null);
  const shopsList = usePagedSearchList<AdminShopRowDto>();
  const [plans, setPlans] = useState<SubscriptionPlanDto[]>([]);
  const [plansLoaded, setPlansLoaded] = useState(false);
  const subsList = usePagedSearchList<OwnerSubscriptionDto>();
  const activityList = usePagedSearchList<AdminActivityItemDto>();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const { page: shopsPage, debouncedSearch: shopsSearch, applyPage: applyShops } = shopsList;
  const { page: subsPage, debouncedSearch: subsSearch, applyPage: applySubs } = subsList;
  const { page: actPage, debouncedSearch: actSearch, applyPage: applyActivity } = activityList;

  const refresh = useCallback(() => setReloadNonce((n) => n + 1), []);
  const onDone = useCallback(() => setLoading(false), []);
  const openPlansTab = useCallback((view: AdminPlansSubView) => {
    setPlansSubView(view);
    setTab('plans');
  }, []);

  const load = useCallback(
    async (signal: AbortSignal) => {
      void reloadNonce;
      setLoading(true);
      setLoadError(null);
      if (tab === 'overview') {
        const res = await getAdminDashboard({ signal });
        if (!signal.aborted) setDashboard(res);
      } else if (tab === 'shops') {
        const res = await listAdminShops(
          { page: shopsPage, limit: 15, search: shopsSearch },
          { signal },
        );
        if (!signal.aborted) applyShops(res);
      } else if (tab === 'plans') {
        if (plansSubView === 'catalog') {
          const res = await listAdminPlans({ signal });
          if (!signal.aborted) {
            setPlans(res.items);
            setPlansLoaded(true);
          }
        } else {
          const [subRes, planRes] = await Promise.all([
            listAdminSubscriptions({ page: subsPage, limit: 15, search: subsSearch }, { signal }),
            listAdminPlans({ signal }),
          ]);
          if (!signal.aborted) {
            applySubs(subRes);
            setPlans(planRes.items);
            setPlansLoaded(true);
          }
        }
      } else {
        const res = await listAdminActivity(
          { page: actPage, limit: 20, search: actSearch },
          { signal },
        );
        if (!signal.aborted) applyActivity(res);
      }
    },
    [
      tab,
      plansSubView,
      shopsPage,
      shopsSearch,
      applyShops,
      subsPage,
      subsSearch,
      applySubs,
      actPage,
      actSearch,
      applyActivity,
      reloadNonce,
    ],
  );

  const isSelfManagedTab =
    tab === 'owners' ||
    tab === 'platform-team' ||
    tab === 'roles' ||
    tab === 'payments' ||
    tab === 'profile';

  useAbortableLoad({
    enabled: enabled && !isSelfManagedTab,
    fallbackError: 'Unable to load admin console data.',
    onError: setLoadError,
    onDone,
    load,
  });

  const hasTabData =
    (tab === 'overview' && dashboard !== null) ||
    (tab === 'shops' && shopsList.pagination !== null) ||
    (tab === 'plans' &&
      (plansSubView === 'catalog' ? plansLoaded : subsList.pagination !== null)) ||
    (tab === 'activity' && activityList.pagination !== null) ||
    isSelfManagedTab;

  return {
    tab,
    setTab,
    plansSubView,
    setPlansSubView,
    openPlansTab,
    dashboard,
    shopsList,
    plans,
    setPlans,
    subsList,
    activityList,
    loading,
    hasTabData,
    loadError,
    reloadNonce,
    refresh,
  };
}
