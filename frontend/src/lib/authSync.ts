export type AuthSyncEventKind = 'SIGNED_IN' | 'SIGNED_OUT' | 'SHOP_SWITCHED';

interface AuthSyncMessage {
  kind: AuthSyncEventKind;
  senderId: string;
}

const AUTH_SYNC_CHANNEL = 'printdesk_auth_sync';
const TAB_INSTANCE_ID = `tab_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;

let channel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!channel) {
    channel = new BroadcastChannel(AUTH_SYNC_CHANNEL);
  }
  return channel;
}

/** Broadcasts non-sensitive session state changes across same-origin tabs via in-memory BroadcastChannel. */
export function broadcastAuthSyncEvent(kind: AuthSyncEventKind): void {
  try {
    getChannel()?.postMessage({ kind, senderId: TAB_INSTANCE_ID } satisfies AuthSyncMessage);
  } catch {
    // Ignore channel serialization/closed errors safely.
  }
}

export interface AuthSyncHandlers {
  onRemoteEvent: (kind: AuthSyncEventKind) => void;
  onFocusOrVisible: () => void;
  onOnline: () => void;
}

let activeRetainCount = 0;
let activeCleanup: (() => void) | null = null;
let subscriberHandlers: AuthSyncHandlers | null = null;

/** Attaches ref-counted cross-tab BroadcastChannel, focus/visibility, and online revalidation listeners. */
export function retainAuthSyncObserver(handlers: AuthSyncHandlers): () => void {
  subscriberHandlers = handlers;
  activeRetainCount += 1;
  if (!activeCleanup) {
    activeCleanup = attachAuthSyncListeners({
      onRemoteEvent: (kind) => subscriberHandlers?.onRemoteEvent(kind),
      onFocusOrVisible: () => subscriberHandlers?.onFocusOrVisible(),
      onOnline: () => subscriberHandlers?.onOnline(),
    });
  }
  return () => {
    activeRetainCount = Math.max(0, activeRetainCount - 1);
    if (activeRetainCount === 0 && activeCleanup) {
      activeCleanup();
      activeCleanup = null;
      subscriberHandlers = null;
    }
  };
}

/** Attaches cross-tab BroadcastChannel, focus/visibility, and online revalidation listeners. */
export function attachAuthSyncListeners(handlers: AuthSyncHandlers): () => void {
  const ch = getChannel();
  const onMessage = (event: MessageEvent<AuthSyncMessage>) => {
    const data = event.data;
    if (!data || data.senderId === TAB_INSTANCE_ID) return;
    if (data.kind === 'SIGNED_IN' || data.kind === 'SIGNED_OUT' || data.kind === 'SHOP_SWITCHED') {
      handlers.onRemoteEvent(data.kind);
    }
  };
  ch?.addEventListener('message', onMessage);

  const onVisibility = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      handlers.onFocusOrVisible();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('focus', handlers.onFocusOrVisible);
    window.addEventListener('online', handlers.onOnline);
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibility);
  }

  return () => {
    ch?.removeEventListener('message', onMessage);
    if (typeof window !== 'undefined') {
      window.removeEventListener('focus', handlers.onFocusOrVisible);
      window.removeEventListener('online', handlers.onOnline);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibility);
    }
  };
}
