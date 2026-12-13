'use client';

import { useEffect, useState } from 'react';
import type { SessionSummaryDto } from '@printdesk/contracts';
import { listActiveSessions, revokeOtherUserSessions, revokeUserSession } from '../lib/api/account';
import { isRequestAbortedError } from '../lib/apiClient';
import { resolveAuthOrUiError } from '../lib/sessionStore';

/**
 * Manages active device sessions listing and revocation for the authenticated operator.
 */
export function useActiveSessions(options: {
  runMutation: (action: () => Promise<void>, fallback: string) => Promise<boolean>;
  onError: (message: string) => void;
  onNotice: (message: string) => void;
}) {
  const { runMutation, onError, onNotice } = options;
  const [sessions, setSessions] = useState<SessionSummaryDto[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [reloadSeq, setReloadSeq] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const result = await listActiveSessions({ signal: controller.signal });
        if (!controller.signal.aborted) setSessions(result.items);
      } catch (err) {
        if (!isRequestAbortedError(err) && !controller.signal.aborted) {
          const msg = resolveAuthOrUiError(err, 'Unable to load active sessions.');
          if (msg) onError(msg);
        }
      } finally {
        if (!controller.signal.aborted) setLoadingSessions(false);
      }
    })();
    return () => controller.abort();
  }, [reloadSeq, onError]);

  const refreshSessions = () => {
    setLoadingSessions(true);
    setReloadSeq((seq) => seq + 1);
  };

  return {
    sessions,
    loadingSessions,
    refreshSessions,
    revokeSession: (sessionId: string) =>
      runMutation(async () => {
        await revokeUserSession(sessionId);
        setSessions((prev) => prev.filter((item) => item.id !== sessionId));
        onNotice('Selected device session signed out.');
      }, 'Unable to revoke session.'),
    revokeOthers: () =>
      runMutation(async () => {
        const res = await revokeOtherUserSessions();
        setSessions((prev) => prev.filter((item) => item.isCurrent));
        onNotice(
          res.revokedCount > 0
            ? `Signed out ${res.revokedCount} other session(s).`
            : 'No other active sessions found.',
        );
      }, 'Unable to sign out other sessions.'),
  };
}
