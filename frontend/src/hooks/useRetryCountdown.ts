'use client';

import { useEffect, useRef, useState } from 'react';

const MAX_AUTO_RETRIES = 5;

export interface RetryCountdownState {
  secondsLeft: number;
  paused: boolean;
  triggerNow: () => void;
}

/**
 * Bounded auto-retry countdown that pauses offline or when hidden, avoiding background polling.
 */
export function useRetryCountdown(
  active: boolean,
  waitSeconds: number,
  offline: boolean,
  onRetry?: () => void,
): RetryCountdownState {
  const [manualResetKey, setManualResetKey] = useState(0);
  const [timerUi, setTimerUi] = useState({ secondsLeft: waitSeconds, paused: false });
  const onRetryRef = useRef(onRetry);

  useEffect(() => {
    onRetryRef.current = onRetry;
  }, [onRetry]);

  useEffect(() => {
    if (!active || waitSeconds <= 0) return;
    let remaining = waitSeconds;
    let attemptCount = 0;
    const timer = globalThis.setInterval(() => {
      if ((typeof document !== 'undefined' && document.hidden) || offline) return;
      remaining -= 1;
      if (remaining > 0) {
        setTimerUi({ secondsLeft: remaining, paused: false });
        return;
      }
      attemptCount += 1;
      if (attemptCount < MAX_AUTO_RETRIES) {
        remaining = waitSeconds;
        setTimerUi({ secondsLeft: waitSeconds, paused: false });
      } else {
        remaining = 0;
        setTimerUi({ secondsLeft: 0, paused: true });
        globalThis.clearInterval(timer);
      }
      onRetryRef.current?.();
    }, 1000);
    return () => globalThis.clearInterval(timer);
  }, [active, waitSeconds, offline, manualResetKey]);

  function triggerNow() {
    setTimerUi({ secondsLeft: waitSeconds, paused: false });
    setManualResetKey((prev) => prev + 1);
    onRetry?.();
  }

  return { secondsLeft: timerUi.secondsLeft, paused: timerUi.paused, triggerNow };
}
