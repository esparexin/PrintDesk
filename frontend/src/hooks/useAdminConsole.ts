'use client';

import { useCallback, useState } from 'react';
import type {
  AdminActivityItemDto,
  AdminDashboardSummaryDto,
  AdminShopRowDto,
  OwnerSubscriptionDto,
  PaginationMeta,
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

export type AdminTabKey =
  'overview' | 'shops' | 'plans' | 'subscriptions' | 'payments' | 'siteLegal' | 'activity';

/**
 * Coordinates Super Admin console tab state, search/pagination queries, and cancellable API reads.
 */
export function useAdminConsole(enabled: boolean) {
  const [tab, setTab] = useState<AdminTabKey>('overview');
  const [dashboard, setDashboard] = useState<AdminDashboardSummaryDto | null>(null);
  const [shops, setShops] = useState<AdminShopRowDto[]>([]);
  const [shopsPagination, setShopsPagination] = useState<PaginationMeta | null>(null);
  const [shopsPage, setShopsPage] = useState(1);
  const [shopSearch, setShopSearchState] = useState('');
  const [plans, setPlans] = useState<SubscriptionPlanDto[]>([]);
  const [subscriptions, setSubscriptions] = useState<OwnerSubscriptionDto[]>([]);
  const [subsPagination, setSubsPagination] = useState<PaginationMeta | null>(null);
  const [subsPage, setSubsPage] = useState(1);
  const [subsSearch, setSubsSearchState] = useState('');
  const [activity, setActivity] = useState<AdminActivityItemDto[]>([]);
  const [activityPagination, setActivityPagination] = useState<PaginationMeta | null>(null);
  const [activityPage, setActivityPage] = useState(1);
  const [activitySearch, setActivitySearchState] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const refresh = useCallback(() => setReloadNonce((n) => n + 1), []);
  const onDone = useCallback(() => setLoading(false), []);

  const setShopSearch = useCallback((value: string) => {
    setShopSearchState(value);
    setShopsPage(1);
  }, []);
  const setSubsSearch = useCallback((value: string) => {
    setSubsSearchState(value);
    setSubsPage(1);
  }, []);
  const setActivitySearch = useCallback((value: string) => {
    setActivitySearchState(value);
    setActivityPage(1);
  }, []);

  const load = useCallback(
    async (signal: AbortSignal) => {
      void reloadNonce;
      setLoading(true);
      setLoadError(null);
      if (tab === 'overview') {
        setDashboard(await getAdminDashboard({ signal }));
        return;
      }
      if (tab === 'shops') {
        const res = await listAdminShops(
          { page: shopsPage, limit: 15, search: shopSearch },
          { signal },
        );
        setShops(res.items);
        setShopsPagination(res.pagination);
        return;
      }
      if (tab === 'plans') {
        setPlans((await listAdminPlans({ signal })).items);
        return;
      }
      if (tab === 'subscriptions') {
        const [subRes, planRes] = await Promise.all([
          listAdminSubscriptions({ page: subsPage, limit: 15, search: subsSearch }, { signal }),
          listAdminPlans({ signal }),
        ]);
        setSubscriptions(subRes.items);
        setSubsPagination(subRes.pagination);
        setPlans(planRes.items);
        return;
      }
      if (tab === 'payments' || tab === 'siteLegal') {
        setLoading(false);
        return;
      }
      const res = await listAdminActivity(
        { page: activityPage, limit: 20, search: activitySearch },
        { signal },
      );
      setActivity(res.items);
      setActivityPagination(res.pagination);
    },
    [tab, shopsPage, shopSearch, subsPage, subsSearch, activityPage, activitySearch, reloadNonce],
  );

  useAbortableLoad({
    enabled,
    fallbackError: 'Unable to load admin console data.',
    onError: setLoadError,
    onDone,
    load,
  });

  return {
    tab,
    setTab,
    dashboard,
    shops,
    setShops,
    shopsPagination,
    shopsPage,
    setShopsPage,
    shopSearch,
    setShopSearch,
    plans,
    setPlans,
    subscriptions,
    setSubscriptions,
    subsPagination,
    subsPage,
    setSubsPage,
    subsSearch,
    setSubsSearch,
    activity,
    activityPagination,
    activityPage,
    setActivityPage,
    activitySearch,
    setActivitySearch,
    loading,
    loadError,
    refresh,
  };
}
