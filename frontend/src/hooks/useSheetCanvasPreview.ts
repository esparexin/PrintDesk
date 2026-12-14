'use client';

import { useCallback, useEffect, useRef } from 'react';
import { isRequestAbortedError } from '../lib/apiClient';
import { renderSheetPageCanvas } from '../lib/editor/canvasRenderer';

type PreviewInput = Omit<Parameters<typeof renderSheetPageCanvas>[0], 'targetCanvas' | 'signal'>;

/** Coalesces rapid pointer/slider updates and publishes only the latest complete preview buffer. */
export function useSheetCanvasPreview(
  input: PreviewInput,
  assetVersion: number,
  onError?: (text: string) => void,
) {
  const target = useRef<HTMLCanvasElement>(null);
  const staging = useRef<HTMLCanvasElement | null>(null);
  const onErrorRef = useRef(onError);
  const latestRef = useRef(input);
  const dirtyRef = useRef(false);
  const runningRef = useRef(false);
  const rafRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    latestRef.current = input;
  });

  const scheduleFlush = useCallback(() => {
    if (rafRef.current || runningRef.current) return;
    const run = () => {
      rafRef.current = 0;
      const output = target.current;
      if (!output || runningRef.current || !dirtyRef.current) return;
      dirtyRef.current = false;
      runningRef.current = true;
      const buffer = (staging.current ??= document.createElement('canvas'));
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      void renderSheetPageCanvas({
        ...latestRef.current,
        targetCanvas: buffer,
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
        })
        .finally(() => {
          if (abortRef.current === ctrl) abortRef.current = null;
          runningRef.current = false;
          if (dirtyRef.current && target.current && !rafRef.current) {
            rafRef.current = requestAnimationFrame(run);
          }
        });
    };
    rafRef.current = requestAnimationFrame(run);
  }, []);

  useEffect(() => {
    abortRef.current?.abort();
  }, [assetVersion, input.pageIndex, input.sourcePreview?.tool, input.sourcePreview?.itemId]);

  useEffect(() => {
    dirtyRef.current = true;
    scheduleFlush();
  }, [
    assetVersion,
    input.canvasSpec,
    input.items,
    input.pageIndex,
    input.beforeMode,
    input.sourcePreview,
    input.cropDraft,
    input.pool,
    input.workerPool,
    input.dpi,
    scheduleFlush,
  ]);

  useEffect(
    () => () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
      abortRef.current?.abort();
      abortRef.current = null;
      runningRef.current = false;
      if (staging.current) {
        staging.current.width = 0;
        staging.current.height = 0;
        staging.current = null;
      }
    },
    [],
  );

  return target;
}
