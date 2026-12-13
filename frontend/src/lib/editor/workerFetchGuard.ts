/** Validates exact URL.origin equality (or local same-origin blob/data assets) for worker fetches. */
export function isAllowedSameOriginAssetUrl(rawUrl: string, currentOrigin: string): boolean {
  if (!rawUrl.trim() || !currentOrigin || currentOrigin === 'null') return false;
  if (rawUrl.startsWith('data:')) return true;
  try {
    const u = new URL(rawUrl, currentOrigin);
    return ['blob:', 'http:', 'https:'].includes(u.protocol) && u.origin === currentOrigin;
  } catch {
    return false;
  }
}

/** Restricts dedicated Web Worker fetches to same-origin assets without touching global window.fetch. */
export function installWorkerSameOriginGuard(): void {
  if (typeof self === 'undefined' || typeof self.fetch !== 'function' || !self.location) return;
  if (typeof window !== 'undefined' && (self as unknown) === (window as unknown)) return;
  const baseFetch = self.fetch.bind(self);
  const currentOrigin = self.location.origin;
  self.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl =
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!isAllowedSameOriginAssetUrl(rawUrl, currentOrigin)) {
      return Promise.resolve(new Response(null, { status: 403 }));
    }
    return baseFetch(input, init);
  };
}
