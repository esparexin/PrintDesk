'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  BackgroundReplacementSpec,
  LayoutPlacement,
  MaskBrushMode,
  MaskBrushStroke,
} from '@printdesk/contracts';
import { isRequestAbortedError } from '../lib/apiClient';
import {
  appendPlacementBrushStroke,
  mergePlacementBackground,
  runBackgroundRemovalTask,
  runPassportFaceAlignTask,
} from '../lib/editor/editorAiActions';
import type {
  EditorImageResourcePool,
  LoadedEditorSourceAsset,
} from '../lib/editor/imageResourcePool';
import type { usePhotoEditorState } from './usePhotoEditorState';

/** Manages on-demand local AI face alignment, background matting, cancellation, and mask brushes. */
export function useEditorAiTools({
  editor,
  pool,
  locked,
  onNotice,
}: {
  editor: ReturnType<typeof usePhotoEditorState>;
  pool: EditorImageResourcePool;
  locked: boolean;
  onNotice: (tone: 'error' | 'info', message: string) => void;
}) {
  const [aiBusy, setAiBusy] = useState<'face' | 'segment' | null>(null);
  const [brushMode, setBrushMode] = useState<'off' | MaskBrushMode>('off');
  const [brushRadiusNorm, setBrushRadiusNorm] = useState(0.04);
  const abortRef = useRef<AbortController | null>(null);

  const cancelAi = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setAiBusy(null);
    onNotice('info', 'Cancelled local AI processing.');
  }, [onNotice]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const updateBackground = useCallback(
    (patch: Partial<BackgroundReplacementSpec>) => {
      editor.updateSelected((i) => mergePlacementBackground(i, patch));
      if (patch.mode === 'original') setBrushMode('off');
    },
    [editor],
  );

  const appendBrushStroke = useCallback(
    (stroke: MaskBrushStroke) =>
      editor.updateSelected((i) => appendPlacementBrushStroke(i, stroke)),
    [editor],
  );

  const runAiTask = useCallback(
    async (
      kind: 'face' | 'segment',
      fallbackError: string,
      fn: (
        active: LayoutPlacement,
        asset: LoadedEditorSourceAsset,
        signal: AbortSignal,
      ) => Promise<void>,
    ) => {
      const active = editor.activeItem;
      const asset = active && !locked && !aiBusy ? pool.get(active.assetId) : undefined;
      if (!active || !asset) return;
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setAiBusy(kind);
      try {
        await fn(active, asset, ctrl.signal);
      } catch (err) {
        if (!isRequestAbortedError(err)) onNotice('error', fallbackError);
      } finally {
        abortRef.current = null;
        setAiBusy(null);
      }
    },
    [aiBusy, editor, locked, onNotice, pool],
  );

  const runPassportFaceAlign = useCallback(
    () =>
      runAiTask(
        'face',
        'Local face detection is unavailable here; manual crop stays active.',
        async (active, asset, signal) => {
          const res = await runPassportFaceAlignTask({
            active,
            asset,
            canvasSpec: editor.doc.canvasSpec,
            pool,
            signal,
          });
          if (signal.aborted) return;
          if (res.apply) editor.updateSelected(res.apply);
          if (res.notice) onNotice('info', res.notice);
        },
      ),
    [editor, onNotice, pool, runAiTask],
  );

  const runBackgroundRemoval = useCallback(
    () =>
      runAiTask(
        'segment',
        'Background removal unavailable here; manual editing stays active.',
        async (active, asset, signal) => {
          const res = await runBackgroundRemovalTask({ active, asset, pool, signal });
          if (signal.aborted) return;
          updateBackground({ mode: 'solid', fillColor: res.fillColor });
          onNotice('info', res.notice);
        },
      ),
    [onNotice, pool, runAiTask, updateBackground],
  );

  return {
    aiBusy,
    brushMode,
    setBrushMode,
    brushRadiusNorm,
    setBrushRadiusNorm,
    cancelAi,
    runPassportFaceAlign,
    runBackgroundRemoval,
    updateBackground,
    appendBrushStroke,
  };
}
