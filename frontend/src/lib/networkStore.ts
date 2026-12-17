export interface NetworkStatusSnapshot {
  online: boolean;
  reconnected: boolean;
}

const SERVER_SNAPSHOT: NetworkStatusSnapshot = { online: true, reconnected: false };
const RECONNECTED_BANNER_MS = 4000;

let snapshot: NetworkStatusSnapshot = SERVER_SNAPSHOT;
let initializedFromNavigator = false;
let listenersBound = false;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function clearReconnectTimer(): void {
  if (reconnectTimer !== null) {
    globalThis.clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function emit(next: NetworkStatusSnapshot): void {
  if (snapshot.online === next.online && snapshot.reconnected === next.reconnected) return;
  snapshot = next;
  for (const listener of listeners) listener();
}

function syncInitialNavigatorState(): void {
  if (initializedFromNavigator || typeof navigator === 'undefined') return;
  initializedFromNavigator = true;
  if (navigator.onLine === false) {
    snapshot = { online: false, reconnected: false };
  }
}

function handleOffline(): void {
  clearReconnectTimer();
  emit({ online: false, reconnected: false });
}

function handleOnline(): void {
  if (snapshot.online) return;
  clearReconnectTimer();
  emit({ online: true, reconnected: true });
  reconnectTimer = globalThis.setTimeout(() => {
    reconnectTimer = null;
    emit({ online: true, reconnected: false });
  }, RECONNECTED_BANNER_MS);
}

function ensureWindowListeners(): void {
  syncInitialNavigatorState();
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;
  window.addEventListener('offline', handleOffline);
  window.addEventListener('online', handleOnline);
}

export function getServerNetworkStatusSnapshot(): NetworkStatusSnapshot {
  return SERVER_SNAPSHOT;
}

export function getNetworkStatusSnapshot(): NetworkStatusSnapshot {
  syncInitialNavigatorState();
  return snapshot;
}

export function subscribeNetworkStatus(listener: () => void): () => void {
  ensureWindowListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function dismissNetworkReconnected(): void {
  clearReconnectTimer();
  emit({ online: snapshot.online, reconnected: false });
}

export function reportOfflineFromRequest(): void {
  ensureWindowListeners();
  handleOffline();
}

export function reportOnlineFromRequest(): void {
  if (!snapshot.online) {
    handleOnline();
  }
}

const MAX_BOUNDED_RETRIES = 2;
const TRANSIENT_RETRY_BASE_MS = 250;
const MAX_HONORED_RETRY_AFTER_MS = 3_000;

export function clampRetryAttempts(attempts?: number): number {
  return Math.max(0, Math.min(attempts ?? 0, MAX_BOUNDED_RETRIES));
}

export function resolveRetryDelayMs(attempt: number, retryAfterSeconds?: number): number {
  if (retryAfterSeconds && retryAfterSeconds > 0) {
    return Math.min(retryAfterSeconds * 1000, MAX_HONORED_RETRY_AFTER_MS);
  }
  return TRANSIENT_RETRY_BASE_MS * (attempt + 1);
}

function waitForRetryDelay(
  ms: number,
  signal: AbortSignal | undefined,
  createAbortedError: () => Error,
): Promise<void> {
  if (signal?.aborted) return Promise.reject(createAbortedError());
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      globalThis.clearTimeout(timer);
      reject(createAbortedError());
    };
    const timer = globalThis.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** Executes a read task with bounded retries on eligible transient failures while respecting aborts. */
export async function runWithTransientRetry<T>(
  task: () => Promise<T>,
  options: {
    retryAttempts?: number | undefined;
    signal?: AbortSignal | undefined;
    shouldRetry: (error: unknown) => boolean;
    getRetryAfterSeconds: (error: unknown) => number | undefined;
    createAbortedError: () => Error;
  },
): Promise<T> {
  const maxRetries = clampRetryAttempts(options.retryAttempts);
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const value = await task();
      reportOnlineFromRequest();
      return value;
    } catch (err) {
      if (attempt >= maxRetries || !options.shouldRetry(err) || options.signal?.aborted) {
        throw err;
      }
      const delayMs = resolveRetryDelayMs(attempt, options.getRetryAfterSeconds(err));
      await waitForRetryDelay(delayMs, options.signal, options.createAbortedError);
    }
  }
  throw new Error('Retry loop exited unexpectedly');
}

export function resetNetworkStoreForTests(): void {
  clearReconnectTimer();
  if (listenersBound && typeof window !== 'undefined') {
    window.removeEventListener('offline', handleOffline);
    window.removeEventListener('online', handleOnline);
  }
  listenersBound = false;
  initializedFromNavigator = false;
  snapshot = SERVER_SNAPSHOT;
  for (const listener of listeners) listener();
}
