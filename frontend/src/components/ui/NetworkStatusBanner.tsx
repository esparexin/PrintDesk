'use client';

import { useSyncExternalStore } from 'react';
import {
  dismissNetworkReconnected,
  getNetworkStatusSnapshot,
  getServerNetworkStatusSnapshot,
  subscribeNetworkStatus,
} from '../../lib/networkStore';
import { Button } from './Button';
import { StatusBanner } from './StatusBanner';

/**
 * Centralized offline and connection-restored banner subscribing to browser and client request signals.
 */
export function NetworkStatusBanner() {
  const { online, reconnected } = useSyncExternalStore(
    subscribeNetworkStatus,
    getNetworkStatusSnapshot,
    getServerNetworkStatusSnapshot,
  );

  if (online && !reconnected) return null;

  return (
    <div className="mb-3 print:hidden">
      {!online ? (
        <StatusBanner
          tone="warning"
          message="You appear to be offline. Requests will resume once your connection is restored."
        />
      ) : (
        <StatusBanner
          tone="success"
          message="Connection restored."
          action={
            <Button size="sm" variant="secondary" onClick={dismissNetworkReconnected}>
              Dismiss
            </Button>
          }
        />
      )}
    </div>
  );
}
