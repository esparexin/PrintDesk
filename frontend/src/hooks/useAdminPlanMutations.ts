'use client';

import type { Dispatch, SetStateAction } from 'react';
import type {
  AdminShopRowDto,
  AdminUpdateOwnerSubscriptionInput,
  AdminUpdateShopStatusInput,
  CreateSubscriptionPlanInput,
  OwnerSubscriptionDto,
  SubscriptionPlanDto,
  UpdateSubscriptionPlanInput,
} from '@printdesk/contracts';
import {
  archiveAdminPlan,
  createAdminPlan,
  publishAdminPlan,
  updateAdminOwnerSubscription,
  updateAdminPlan,
  updateAdminShopStatus,
} from '../lib/api/admin';
import { useAsyncMutation } from './useAsyncMutation';

export interface AdminMutationTargets {
  setShops: Dispatch<SetStateAction<AdminShopRowDto[]>>;
  setPlans: Dispatch<SetStateAction<SubscriptionPlanDto[]>>;
  setSubscriptions: Dispatch<SetStateAction<OwnerSubscriptionDto[]>>;
}

function replaceById<T>(items: T[], getId: (item: T) => string, next: T): T[] {
  const id = getId(next);
  return items.map((item) => (getId(item) === id ? next : item));
}

/**
 * Coordinates Super Admin shop, plan, and owner subscription mutations using authoritative responses.
 */
export function useAdminMutations(targets: AdminMutationTargets) {
  const mutation = useAsyncMutation();

  const updateShopStatus = (
    shopId: string,
    input: AdminUpdateShopStatusInput,
    successNotice: string,
  ) =>
    mutation.runMutation(async () => {
      const updated = await updateAdminShopStatus(shopId, input);
      targets.setShops((prev) => replaceById(prev, (s) => s.shopId, updated));
      mutation.setNotice(successNotice);
    }, 'Unable to update shop status.');

  const toggleShopStatus = (shop: AdminShopRowDto, field: 'isActive' | 'ownerActive') =>
    updateShopStatus(
      shop.shopId,
      field === 'isActive' ? { isActive: !shop.isActive } : { ownerActive: !shop.ownerActive },
      field === 'isActive'
        ? `Shop "${shop.shopName}" ${shop.isActive ? 'disabled' : 'enabled'}.`
        : `Owner ${shop.ownerEmail} ${shop.ownerActive ? 'suspended' : 'reactivated'}.`,
    );

  const createPlan = (input: CreateSubscriptionPlanInput) =>
    mutation.runMutation(async () => {
      const created = await createAdminPlan(input);
      targets.setPlans((prev) => [created, ...prev]);
      mutation.setNotice(`Plan "${created.name}" created as draft.`);
    }, 'Unable to create subscription plan.');

  const updatePlan = (planId: string, input: UpdateSubscriptionPlanInput) =>
    mutation.runMutation(async () => {
      const updated = await updateAdminPlan(planId, input);
      targets.setPlans((prev) => replaceById(prev, (p) => p.id, updated));
      mutation.setNotice(`Plan "${updated.name}" updated.`);
    }, 'Unable to update subscription plan.');

  const publishPlan = (planId: string) =>
    mutation.runMutation(async () => {
      const updated = await publishAdminPlan(planId);
      targets.setPlans((prev) => replaceById(prev, (p) => p.id, updated));
      mutation.setNotice(`Plan "${updated.name}" published.`);
    }, 'Unable to publish subscription plan.');

  const archivePlan = (planId: string) =>
    mutation.runMutation(async () => {
      const updated = await archiveAdminPlan(planId);
      targets.setPlans((prev) => replaceById(prev, (p) => p.id, updated));
      mutation.setNotice(`Plan "${updated.name}" archived.`);
    }, 'Unable to archive subscription plan.');

  const updateOwnerSubscription = (ownerUserId: string, input: AdminUpdateOwnerSubscriptionInput) =>
    mutation.runMutation(async () => {
      const updated = await updateAdminOwnerSubscription(ownerUserId, input);
      targets.setSubscriptions((prev) => replaceById(prev, (s) => s.ownerUserId, updated));
      mutation.setNotice('Owner subscription updated.');
    }, 'Unable to update owner subscription.');

  return {
    busy: mutation.busy,
    error: mutation.error,
    notice: mutation.notice,
    setError: mutation.setError,
    setNotice: mutation.setNotice,
    updateShopStatus,
    toggleShopStatus,
    createPlan,
    updatePlan,
    publishPlan,
    archivePlan,
    updateOwnerSubscription,
  };
}
