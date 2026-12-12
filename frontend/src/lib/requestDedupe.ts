export interface InFlightEntry<T> {
  controller: AbortController;
  subscribers: number;
  promise: Promise<T>;
}

/**
 * Coordinates subscriber-counted in-flight GET deduplication so cancelling one consumer never aborts another.
 */
export function createInFlightTracker() {
  const active = new Map<string, InFlightEntry<unknown>>();

  function subscribe<T>(
    key: string,
    entry: InFlightEntry<T>,
    signal: AbortSignal | undefined,
    createAbortedError: () => Error,
  ): Promise<T> {
    if (signal?.aborted) {
      return Promise.reject(createAbortedError());
    }
    entry.subscribers += 1;
    return new Promise<T>((resolve, reject) => {
      let settled = false;
      const onAbort = () => {
        if (settled) return;
        settled = true;
        entry.subscribers = Math.max(0, entry.subscribers - 1);
        if (entry.subscribers === 0) {
          if (active.get(key) === entry) active.delete(key);
          entry.controller.abort();
        }
        reject(createAbortedError());
      };
      signal?.addEventListener('abort', onAbort, { once: true });

      void entry.promise.then(
        (value) => {
          if (settled) return;
          settled = true;
          signal?.removeEventListener('abort', onAbort);
          entry.subscribers = Math.max(0, entry.subscribers - 1);
          resolve(value);
        },
        (reason) => {
          if (settled) return;
          settled = true;
          signal?.removeEventListener('abort', onAbort);
          entry.subscribers = Math.max(0, entry.subscribers - 1);
          reject(reason);
        },
      );
    });
  }

  return {
    run<T>(
      key: string,
      signal: AbortSignal | undefined,
      createAbortedError: () => Error,
      start: (sharedSignal: AbortSignal) => Promise<T>,
    ): Promise<T> {
      let entry = active.get(key) as InFlightEntry<T> | undefined;
      if (!entry) {
        const controller = new AbortController();
        const created: InFlightEntry<T> = {
          controller,
          subscribers: 0,
          promise: Promise.resolve(undefined as unknown as T),
        };
        created.promise = start(controller.signal).finally(() => {
          if (active.get(key) === created) active.delete(key);
        });
        active.set(key, created as InFlightEntry<unknown>);
        entry = created;
      }
      return subscribe(key, entry, signal, createAbortedError);
    },
  };
}
