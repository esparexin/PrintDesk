import {
  canInviteOrPromoteRole,
  type AddShopMemberInput,
  type ShopDetailDto,
  type ShopMemberDto,
  type ShopSubscriptionSummaryDto,
  type StaffInvitationDto,
  type UserRole,
} from '@printdesk/contracts';
import { formatDisplayTimestamp, getSubscriptionTone } from '../../lib/formatting';
import { Button } from '../ui/Button';
import { Panel } from '../ui/Panel';
import type { RowActionItem } from '../ui/RowActions';
import { StatusBadge } from '../ui/StatusBadge';
import { StatusBanner } from '../ui/StatusBanner';

export function buildMemberActionItems(input: {
  member: ShopMemberDto;
  disabled: boolean;
  onUpdateRole?: ((data: AddShopMemberInput) => Promise<boolean>) | undefined;
  onRemove: () => void;
}): RowActionItem[] {
  const nextRole: UserRole = input.member.role === 'OWNER' ? 'OPERATOR' : 'OWNER';
  return [
    ...(input.onUpdateRole && canInviteOrPromoteRole(nextRole)
      ? [
          {
            label: `Make ${nextRole}`,
            variant: 'secondary' as const,
            disabled: input.disabled,
            onClick: () => void input.onUpdateRole?.({ email: input.member.email, role: nextRole }),
          },
        ]
      : []),
    {
      label: 'Remove',
      variant: 'danger',
      disabled: input.disabled,
      onClick: input.onRemove,
    },
  ];
}

export function getShopStaffQuota(
  members: readonly ShopMemberDto[],
  invitations: readonly StaffInvitationDto[],
  subscription?: ShopSubscriptionSummaryDto,
) {
  const activeOperators = members.filter((m) => m.role === 'OPERATOR').length;
  const pendingInvites = invitations.filter((i) => i.status === 'PENDING').length;
  const quotaReached = Boolean(
    subscription &&
    (!subscription.acceptingOrders ||
      activeOperators + pendingInvites >= subscription.maxStaffPerOwner),
  );
  return { activeOperators, quotaReached };
}

export interface ShopSubscriptionBannerProps {
  detail: ShopDetailDto;
  compactWarningOnly?: boolean;
  onGoToBilling?: (() => void) | undefined;
}

/**
 * Displays owner subscription plan, trial/period end, and operator seat usage inside /dashboard.
 */
export function ShopSubscriptionBanner({
  detail,
  compactWarningOnly = false,
  onGoToBilling,
}: ShopSubscriptionBannerProps) {
  const sub = detail.subscription;
  if (!sub) return null;

  if (sub.status === 'EXPIRED') {
    const isOwner = detail.myRole === 'OWNER';
    return (
      <StatusBanner
        tone="warning"
        message={
          isOwner
            ? 'Subscription expired. New customer upload orders and team invitations are paused until renewal. Existing active orders can still be completed and printed.'
            : 'Subscription expired. New customer upload orders are paused until the shop owner renews the plan. Existing active orders can still be completed and printed.'
        }
        action={
          isOwner && onGoToBilling ? (
            <Button variant="secondary" size="sm" onClick={onGoToBilling}>
              Open Billing &amp; Plan
            </Button>
          ) : undefined
        }
      />
    );
  }

  if (compactWarningOnly) return null;

  const activeOperators = detail.members.filter((m) => m.role === 'OPERATOR').length;
  const endIso = sub.status === 'TRIAL' ? sub.trialEndsAt : sub.currentPeriodEnd;
  const endLabel = sub.status === 'TRIAL' ? 'Trial ends' : 'Renews';

  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <StatusBadge tone={getSubscriptionTone(sub.status)}>{sub.status}</StatusBadge>
          <span className="text-sm font-medium text-[var(--color-text-primary)]">
            {sub.planName}
          </span>
          <span className="text-xs text-[var(--color-text-secondary)]">
            {endLabel}: {formatDisplayTimestamp(endIso)}
          </span>
        </div>
        <span className="text-xs font-medium tabular-nums text-[var(--color-text-secondary)]">
          Operator seats: {activeOperators} / {sub.maxStaffPerOwner}
        </span>
      </div>
    </Panel>
  );
}
