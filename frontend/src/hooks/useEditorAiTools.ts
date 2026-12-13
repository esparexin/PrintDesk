'use client';

import { useEffect, useRef, useState } from 'react';
import type {
  BackgroundReplacementSpec,
  MaskBrushMode,
  MaskBrushStroke,
} from '@printdesk/contracts';
import { AiTaskError, type AiTaskPhase } from '../lib/editor/aiTaskState';
import {
  appendPlacementBrushStroke,
  mergePlacementBackground,
  runBackgroundRemovalTask,
  runPassportFaceAlignTask,
} from '../lib/editor/editorAiActions';
import type { EditorImageResourcePool } from '../lib/editor/imageResourcePool';
import type { usePhotoEditorState } from './usePhotoEditorState';

type AiAction = 'face' | 'solid' | 'transparent';
type AiFeedback =
  | { phase: AiTaskPhase; action: AiAction }
  | { phase: 'failed'; action: AiAction; message: string; itemId: string; retryable: boolean };

export function useEditorAiTools({
  editor,
  pool,
  locked,
  notices,
}: {
  editor: ReturnType<typeof usePhotoEditorState>;
  pool: EditorImageResourcePool;
  locked: boolean;
  notices: {
    setNotice: (tone: 'error' | 'info', message: string) => void;
    clearNotice: () => void;
  };
}) {
  const [feedback, setFeedback] = useState<AiFeedback | null>(null);
  const [brushMode, setBrushMode] = useState<'off' | MaskBrushMode>('off');
  const [brushRadiusNorm, setBrushRadiusNorm] = useState(0.04);
  const abortRef = useRef<AbortController | null>(null);
  const activeItem = editor.activeItem;
  const aiBusy = feedback !== null && feedback.phase !== 'failed';

  useEffect(
    () => () => {
      const ctrl = abortRef.current;
      abortRef.current = null;
      ctrl?.abort();
    },
    [],
  );

  useEffect(() => {
    if (locked) abortRef.current?.abort();
  }, [locked]);

  const updateBackground = (patch: Partial<BackgroundReplacementSpec>) => {
    editor.updateSelected((i) => mergePlacementBackground(i, patch));
    if (patch.mode === 'original') {
      setFeedback(null);
      setBrushMode('off');
    }
  };

  async function runAiTask(action: AiAction) {
    if (!activeItem || locked || abortRef.current) return;
    const asset = pool.get(activeItem.assetId);
    if (!asset) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    notices.clearNotice();
    setFeedback({ phase: 'loading', action });
    const options = {
      signal: ctrl.signal,
      onPhase: (phase: AiTaskPhase) => {
        if (!ctrl.signal.aborted) setFeedback({ phase, action });
      },
    };
    try {
      if (action === 'face') {
        const result = await runPassportFaceAlignTask({
          active: activeItem,
          asset,
          canvasSpec: editor.doc.canvasSpec,
          pool,
          options,
        });
        ctrl.signal.throwIfAborted();
        if (result.apply) editor.updatePlacements([activeItem.id], result.apply);
        notices.setNotice('info', result.notice);
      } else {
        const items = editor.selectedItems.length ? editor.selectedItems : [activeItem];
        const notice = await runBackgroundRemovalTask({
          assetIds: [...new Set(items.map((item) => item.assetId))],
          pool,
          options,
        });
        ctrl.signal.throwIfAborted();
        editor.updatePlacements(
          items.map((item) => item.id),
          (item) => mergePlacementBackground(item, { mode: action }),
        );
        notices.setNotice('info', notice);
      }
      setFeedback(null);
    } catch (err) {
      if (abortRef.current !== ctrl) return;
      if (ctrl.signal.aborted) {
        setFeedback(null);
        notices.setNotice('info', 'Cancelled local photo processing.');
      } else {
        const failure = err instanceof AiTaskError ? err : new AiTaskError('processing-failed');
        setFeedback({
          phase: 'failed',
          action,
          message: failure.message,
          itemId: activeItem.id,
          retryable: failure.failure !== 'unsupported',
        });
      }
    } finally {
      if (abortRef.current === ctrl) abortRef.current = null;
    }
  }

  const current =
    feedback?.phase === 'failed' && feedback.itemId !== activeItem?.id ? null : feedback;
  return {
    aiBusy,
    feedback: current,
    retryAi: () => {
      if (current?.phase === 'failed') void runAiTask(current.action);
    },
    brushMode,
    setBrushMode,
    brushRadiusNorm,
    setBrushRadiusNorm,
    cancelAi: () => abortRef.current?.abort(),
    runPassportFaceAlign: () => runAiTask('face'),
    runBackgroundRemoval: (mode: 'solid' | 'transparent' = 'solid') => runAiTask(mode),
    updateBackground,
    appendBrushStroke: (itemId: string, stroke: MaskBrushStroke) =>
      editor.updatePlacements([itemId], (i) => appendPlacementBrushStroke(i, stroke)),
  };
}
