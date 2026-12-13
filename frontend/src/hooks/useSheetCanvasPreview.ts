'use client';

import { useEffect, useRef } from 'react';
import { isRequestAbortedError } from '../lib/apiClient';
import { renderSheetPageCanvas } from '../lib/editor/canvasRenderer';

type PreviewInput = Omit<Parameters<typeof renderSheetPageCanvas>[0], 'targetCanvas' | 'signal'>;

export function useSheetCanvasPreview(
  input: PreviewInput,
  assetVersion: number,
  onError?: (text: string) => void,
) {
  const target = useRef<HTMLCanvasElement>(null);
  const staging = useRef<HTMLCanvasElement | null>(null);
  const onErrorRef = useRef(onError);
  useEffect(() => void (onErrorRef.current = onError), [onError]);
  const { canvasSpec, items, pageIndex, beforeMode, sourcePreview, pool, workerPool, dpi } = input;

  useEffect(
    () => () => {
      if (staging.current) {
        staging.current.width = 0;
        staging.current.height = 0;
        staging.current = null;
      }
    },
    [],
  );

  useEffect(() => {
    const output = target.current;
    if (!output) return;
    const ctrl = new AbortController();
    const buffer = (staging.current ??= document.createElement('canvas'));
    const frame = requestAnimationFrame(() => {
      void renderSheetPageCanvas({
        targetCanvas: buffer,
        canvasSpec,
        items,
        pageIndex,
        beforeMode,
        sourcePreview,
        pool,
        workerPool,
        dpi,
        signal: ctrl.signal,
      })
        .then(() => {
          if (ctrl.signal.aborted) return;
          if (output.width !== buffer.width) output.width = buffer.width;
          if (output.height !== buffer.height) output.height = buffer.height;
          output.getContext('2d')?.drawImage(buffer, 0, 0);
        })
        .catch((error: unknown) => {
          if (!ctrl.signal.aborted && !isRequestAbortedError(error)) {
            onErrorRef.current?.(
              error instanceof Error ? error.message : 'Unable to render sheet preview.',
            );
          }
        });
    });
    return () => {
      cancelAnimationFrame(frame);
      ctrl.abort();
    };
  }, [
    assetVersion,
    canvasSpec,
    items,
    pageIndex,
    beforeMode,
    sourcePreview,
    pool,
    workerPool,
    dpi,
  ]);

  return target;
}
