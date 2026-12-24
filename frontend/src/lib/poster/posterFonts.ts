export const POSTER_FONT_FAMILY =
  "'Noto Sans Telugu', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif";

const TELUGU_FONT_SOURCES: ReadonlyArray<{ weight: string; url: string }> = [
  { weight: '400', url: '/fonts/noto-sans-telugu/noto-sans-telugu-telugu-400-normal.woff2' },
  { weight: '600', url: '/fonts/noto-sans-telugu/noto-sans-telugu-telugu-600-normal.woff2' },
  { weight: '700', url: '/fonts/noto-sans-telugu/noto-sans-telugu-telugu-700-normal.woff2' },
];

let loadPromise: Promise<void> | null = null;

/**
 * Loads self-hosted Noto Sans Telugu font faces on demand so initial dashboard and storefront routes remain unaffected.
 */
export function ensurePosterTeluguFontsLoaded(): Promise<void> {
  if (typeof document === 'undefined' || typeof FontFace === 'undefined') {
    return Promise.resolve();
  }
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      const loaded = await Promise.all(
        TELUGU_FONT_SOURCES.map(async (src) => {
          const face = new FontFace('Noto Sans Telugu', `url(${src.url}) format('woff2')`, {
            weight: src.weight,
            style: 'normal',
            display: 'swap',
          });
          await face.load();
          return face;
        }),
      );
      for (const face of loaded) {
        document.fonts.add(face);
      }
      await document.fonts.ready;
    } catch (error) {
      loadPromise = null;
      throw error;
    }
  })();

  return loadPromise;
}
