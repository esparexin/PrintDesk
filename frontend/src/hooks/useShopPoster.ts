'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getPosterPaperSpec,
  getPosterTheme,
  type PosterExportFormat,
  type PosterPaperSizeId,
  type PosterThemeId,
} from '../lib/poster/posterConfig';
import { ensurePosterTeluguFontsLoaded } from '../lib/poster/posterFonts';
import { generateShopQrMatrix, type ShopQrMatrix } from '../lib/qr';

/** Coordinates poster customization state, on-demand Telugu font/QR loading, and race-safe exports. */
export function useShopPoster(input: {
  open: boolean;
  shopId: string;
  shopName: string;
  shopSlug: string;
  publicUrl: string;
}) {
  const { open, shopId, shopName, shopSlug, publicUrl } = input;
  const contextKey = `${shopId}:${publicUrl}`;
  const [themeId, setThemeId] = useState<PosterThemeId>('blue-green');
  const [paperSize, setPaperSize] = useState<PosterPaperSizeId>('a4');
  const [format, setFormat] = useState<PosterExportFormat>('pdf');
  const [qrState, setQrState] = useState<{ url: string; matrix: ShopQrMatrix } | null>(null);
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    key: string;
    error: string | null;
    notice: string | null;
  } | null>(null);

  const exportingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const contextKeyRef = useRef(contextKey);

  const qrMatrix = qrState?.url === publicUrl ? qrState.matrix : null;
  const exporting = exportingKey === contextKey;
  const error = feedback?.key === contextKey ? feedback.error : null;
  const notice = feedback?.key === contextKey ? feedback.notice : null;
  const loadingPreview = open && qrMatrix === null && !error;

  useEffect(() => {
    contextKeyRef.current = contextKey;
    abortRef.current?.abort();
    abortRef.current = null;
    exportingRef.current = false;
  }, [contextKey]);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      abortRef.current = null;
      return;
    }
    let cancelled = false;
    void Promise.all([
      generateShopQrMatrix(publicUrl, 'M'),
      ensurePosterTeluguFontsLoaded().catch(() => undefined),
    ])
      .then(([matrix]) => {
        if (!cancelled) setQrState({ url: publicUrl, matrix });
      })
      .catch(() => {
        if (!cancelled) {
          setFeedback({
            key: contextKey,
            error: 'Unable to prepare poster QR preview. Please try again.',
            notice: null,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [contextKey, open, publicUrl]);

  const downloadPoster = useCallback(async () => {
    if (exportingRef.current) return;
    const expectedKey = contextKey;
    const controller = new AbortController();
    abortRef.current = controller;
    exportingRef.current = true;
    setExportingKey(expectedKey);
    setFeedback(null);
    try {
      const { exportShopPoster } = await import('../lib/poster/posterExporter');
      if (controller.signal.aborted || contextKeyRef.current !== expectedKey) return;
      const asset = await exportShopPoster({
        shopName,
        shopSlug,
        publicUrl,
        themeId,
        paperSize,
        format,
        signal: controller.signal,
      });
      if (controller.signal.aborted || contextKeyRef.current !== expectedKey) return;
      setFeedback({ key: expectedKey, error: null, notice: `Downloaded ${asset.filename}.` });
    } catch (err) {
      if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) return;
      setFeedback({
        key: expectedKey,
        error: 'Unable to generate poster file. Please try again.',
        notice: null,
      });
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        exportingRef.current = false;
        setExportingKey((prev) => (prev === expectedKey ? null : prev));
      }
    }
  }, [contextKey, format, paperSize, publicUrl, shopName, shopSlug, themeId]);

  return {
    themeId,
    setThemeId: (next: PosterThemeId) => {
      setThemeId(next);
      setFeedback(null);
    },
    paperSize,
    setPaperSize: (next: PosterPaperSizeId) => {
      setPaperSize(next);
      setFeedback(null);
    },
    format,
    setFormat: (next: PosterExportFormat) => {
      setFormat(next);
      setFeedback(null);
    },
    activeTheme: getPosterTheme(themeId),
    activePaper: getPosterPaperSpec(paperSize),
    qrMatrix,
    loadingPreview,
    exporting,
    error,
    notice,
    downloadPoster,
  };
}
