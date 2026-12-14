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

export type AdminTabKey = 'overview' | 'shops' | 'plans' | 'payments' | 'profile' | 'activity';
export type AdminPlansSubView = 'catalog' | 'subscriptions';

function usePagedList<T>() {
  const [items, setItems] = useState<T[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearchState] = useState('');
  const setSearch = useCallback((value: string) => {
    setSearchState(value);
    setPage(1);
  }, []);
  const applyPage = useCallback((res: { items: T[]; pagination: PaginationMeta }) => {
    setItems(res.items);
    setPagination(res.pagination);
  }, []);
  return { items, setItems, pagination, page, setPage, search, setSearch, applyPage };
}

/**
 * Coordinates Super Admin console tab state, search/pagination queries, and cancellable API reads.
 */
export function useAdminConsole(enabled: boolean) {
  const [tab, setTab] = useState<AdminTabKey>('overview');
  const [plansSubView, setPlansSubView] = useState<AdminPlansSubView>('catalog');
  const [dashboard, setDashboard] = useState<AdminDashboardSummaryDto | null>(null);
  const shopsList = usePagedList<AdminShopRowDto>();
  const [plans, setPlans] = useState<SubscriptionPlanDto[]>([]);
  const subsList = usePagedList<OwnerSubscriptionDto>();
  const activityList = usePagedList<AdminActivityItemDto>();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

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
        setDashboard(await getAdminDashboard({ signal }));
        return;
      }
      if (tab === 'shops') {
        shopsList.applyPage(
          await listAdminShops(
            { page: shopsList.page, limit: 15, search: shopsList.search },
            { signal },
          ),
        );
        return;
      }
      if (tab === 'plans') {
        if (plansSubView === 'catalog') {
          setPlans((await listAdminPlans({ signal })).items);
          return;
        }
        const [subRes, planRes] = await Promise.all([
          listAdminSubscriptions(
            { page: subsList.page, limit: 15, search: subsList.search },
            { signal },
          ),
          listAdminPlans({ signal }),
        ]);
        subsList.applyPage(subRes);
        setPlans(planRes.items);
        return;
      }
      if (tab === 'payments' || tab === 'profile') {
        setLoading(false);
        return;
      }
      activityList.applyPage(
        await listAdminActivity(
          { page: activityList.page, limit: 20, search: activityList.search },
          { signal },
        ),
      );
    },
    [
      tab,
      plansSubView,
      shopsList.page,
      shopsList.search,
      shopsList.applyPage,
      subsList.page,
      subsList.search,
      subsList.applyPage,
      activityList.page,
      activityList.search,
      activityList.applyPage,
      reloadNonce,
    ],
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
    loadError,
    refresh,
  };
}
