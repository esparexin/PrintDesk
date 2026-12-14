'use client';

import { useEffect, useRef, useState } from 'react';
import type {
  BackgroundReplacementSpec,
  MaskBrushMode,
  MaskBrushStroke,
} from '@printdesk/contracts';
import type { NormalizedFaceDetection } from '@printdesk/editor-core';
import {
  appendPlacementBrushStroke,
  applySelectedPassportFace,
  mergePlacementBackground,
  runEditorAiToolAction,
  toAiFailureFeedback,
  type AiToolAction,
  type AiToolFeedback,
} from '../lib/editor/editorAiActions';
import type { EditorImageResourcePool } from '../lib/editor/imageResourcePool';
import type { usePhotoEditorState } from './usePhotoEditorState';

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
  const [feedback, setFeedback] = useState<AiToolFeedback | null>(null);
  const [brushMode, setBrushMode] = useState<'off' | MaskBrushMode>('off');
  const [brushRadiusNorm, setBrushRadiusNorm] = useState(0.04);
  const [pendingFaces, setPendingFaces] = useState<{
    itemId: string;
    faces: readonly NormalizedFaceDetection[];
  } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const activeItem = editor.activeItem;
  const aiBusy = feedback !== null && feedback.phase !== 'failed';

  useEffect(
    () => () => {
      abortRef.current?.abort();
      abortRef.current = null;
    },
    [],
  );
  useEffect(() => {
    if (locked) abortRef.current?.abort();
  }, [locked]);

  async function runAiTask(action: AiToolAction) {
    if (!activeItem || locked || abortRef.current) return;
    const asset = pool.get(activeItem.assetId);
    if (!asset) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    notices.clearNotice();
    setFeedback({ phase: 'loading', action });
    try {
      await runEditorAiToolAction({
        action,
        active: activeItem,
        selectedItems: editor.selectedItems,
        asset,
        canvasSpec: editor.doc.canvasSpec,
        pool,
        options: {
          signal: ctrl.signal,
          onPhase: (phase) => !ctrl.signal.aborted && setFeedback({ phase, action }),
        },
        onApply: editor.updatePlacements,
        onPendingFaces: (faces) => setPendingFaces(faces ? { itemId: activeItem.id, faces } : null),
        onNotice: (msg) => notices.setNotice('info', msg),
      });
      setFeedback(null);
    } catch (err) {
      if (abortRef.current !== ctrl) return;
      if (ctrl.signal.aborted) {
        setFeedback(null);
        notices.setNotice('info', 'Cancelled local photo processing.');
      } else {
        setFeedback(toAiFailureFeedback(err, action, activeItem.id));
      }
    } finally {
      if (abortRef.current === ctrl) abortRef.current = null;
    }
  }

  const current =
    feedback?.phase === 'failed' && feedback.itemId !== activeItem?.id ? null : feedback;
  const activePending =
    pendingFaces && activeItem && pendingFaces.itemId === activeItem.id ? pendingFaces.faces : null;
  return {
    aiBusy,
    feedback: current,
    pendingPassportFaces: activePending,
    retryAi: () => current?.phase === 'failed' && void runAiTask(current.action),
    brushMode,
    setBrushMode,
    brushRadiusNorm,
    setBrushRadiusNorm,
    cancelAi: () => abortRef.current?.abort(),
    runPassportFaceAlign: () => runAiTask('face'),
    selectPassportFace: (faceIndex: number) => {
      const asset = activeItem ? pool.get(activeItem.assetId) : undefined;
      if (!activeItem || !activePending || !asset) return;
      const res = applySelectedPassportFace({
        active: activeItem,
        asset,
        faces: activePending,
        faceIndex,
        canvasSpec: editor.doc.canvasSpec,
      });
      setPendingFaces(null);
      if (res.status === 'aligned') editor.updatePlacements([activeItem.id], res.apply);
      notices.setNotice('info', res.notice);
    },
    cancelPassportFaceSelection: () => {
      setPendingFaces(null);
      notices.clearNotice();
    },
    runBackgroundRemoval: (mode: 'solid' | 'transparent' = 'solid') => runAiTask(mode),
    updateBackground: (patch: Partial<BackgroundReplacementSpec>) => {
      editor.updateSelected((i) => mergePlacementBackground(i, patch));
      if (patch.mode === 'original') {
        setFeedback(null);
        setBrushMode('off');
      }
    },
    appendBrushStroke: (itemId: string, stroke: MaskBrushStroke) =>
      editor.updatePlacements([itemId], (i) => appendPlacementBrushStroke(i, stroke)),
  };
}
