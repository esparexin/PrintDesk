'use client';

import type { OrderStatus } from '@printdesk/contracts';
import { getContextualStatusActions } from '../../lib/operatorOrderState';
import { Button } from '../ui/Button';

export interface OrderDetailStatusActionsProps {
  status: OrderStatus;
  hasPrimaryPrintCta: boolean;
  mutatingStatus: boolean;
  onStatusTransition: (status: OrderStatus) => void;
}

/** Displays contextual pickup status transitions (e.g. Start Preparing, Mark Ready for Pickup). */
export function OrderDetailStatusActions({
  status,
  hasPrimaryPrintCta,
  mutatingStatus,
  onStatusTransition,
}: OrderDetailStatusActionsProps) {
  const actions = getContextualStatusActions(status);
  if (actions.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] px-3 py-2">
      <span className="text-xs font-medium text-[var(--color-text-secondary)]">
        Update pickup status
      </span>
      <div className="flex flex-wrap gap-1.5">
        {actions.map((act) => (
          <Button
            key={act.toStatus}
            variant={!hasPrimaryPrintCta && act.isPrimary ? 'primary' : 'secondary'}
            size="sm"
            disabled={mutatingStatus}
            onClick={() => onStatusTransition(act.toStatus)}
          >
            {mutatingStatus ? 'Updating…' : act.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
