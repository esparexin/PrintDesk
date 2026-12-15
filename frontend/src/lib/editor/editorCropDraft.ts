import {
  DEFAULT_IMAGE_TRANSFORM,
  type LayoutPlacement,
  type NormalizedCropRect,
} from '@printdesk/contracts';
import {
  applyCropToPlacementRect,
  applyNinePointCropDrag,
  createEditorHistory,
  pushHistorySnapshot,
  redoHistorySnapshot,
  replacePresentSnapshot,
  setCropAspectLock,
  undoHistorySnapshot,
  type CropHandle,
} from '@printdesk/editor-core';
import type { Dispatch, SetStateAction } from 'react';
import type { EditorDocumentSnapshot } from './editorDocHelpers';
import { mapSelectedItemsInDoc } from './editorStateActions';
import {
  commitEditorHookStep,
  resolveSelectionTarget,
  selectionOnPage,
  stepEditorHookHistory,
  type EditorHookState,
} from './editorStateHistory';

function sameCrop(a: NormalizedCropRect, b: NormalizedCropRect): boolean {
  return (
    a.x === b.x &&
    a.y === b.y &&
    a.width === b.width &&
    a.height === b.height &&
    a.aspectLocked === b.aspectLocked &&
    a.targetAspectRatio === b.targetAspectRatio &&
    a.presetId === b.presetId
  );
}

/** Projects placement bounds for a pending crop rect without modifying the document. */
export function projectCroppedPlacement(
  item: LayoutPlacement,
  nextCrop: NormalizedCropRect,
): LayoutPlacement {
  if (sameCrop(nextCrop, item.transform.crop)) return item;
  const nextRect = applyCropToPlacementRect(item, item.transform.crop, nextCrop, {
    rotationDeg: item.transform.rotationDeg,
    flipX: item.transform.flipX,
    flipY: item.transform.flipY,
  });
  return {
    ...item,
    ...nextRect,
    imageFit: undefined,
    resizeAspectLocked: true,
    transform: { ...item.transform, crop: nextCrop },
  };
}

/** Applies a crop draft to a document snapshot cleanly (used on commit or direct save). */
export function applyCropDraftToDoc(
  doc: EditorDocumentSnapshot,
  draft: { itemId: string; crop: NormalizedCropRect },
): EditorDocumentSnapshot {
  return mapSelectedItemsInDoc(doc, [draft.itemId], (item) =>
    projectCroppedPlacement(item, draft.crop),
  );
}

export function applyFinishCropState(state: EditorHookState, apply: boolean): EditorHookState {
  if (!state.cropDraft) return state;
  const clear: EditorHookState = {
    ...state,
    cropDraft: null,
    gestureActive: false,
    gesturePushed: false,
  };
  if (!apply) return clear;
  const doc = applyCropDraftToDoc(state.history.present, state.cropDraft);
  return commitEditorHookStep(clear, { doc }, false);
}

export function stepEditorOrCropHistory(
  state: EditorHookState,
  dir: 'undo' | 'redo',
): EditorHookState {
  if (state.cropDraft) {
    const fn = dir === 'undo' ? undoHistorySnapshot : redoHistorySnapshot;
    const nextHist = fn(state.cropDraft.history);
    return {
      ...state,
      cropDraft: { ...state.cropDraft, crop: nextHist.present, history: nextHist },
    };
  }
  return stepEditorHookHistory(state, dir === 'undo' ? undoHistorySnapshot : redoHistorySnapshot);
}

export function switchSelectionWithCropCommit(
  state: EditorHookState,
  target: string[] | 'all' | 'none',
): EditorHookState {
  const base =
    state.cropDraft &&
    (target === 'none' ||
      target === 'all' ||
      target[0] !== state.cropDraft.itemId ||
      target.length !== 1)
      ? applyFinishCropState(state, true)
      : state;
  return resolveSelectionTarget(base, target);
}

export function selectPageWithCropCommit(state: EditorHookState, page: number): EditorHookState {
  const base = state.cropDraft ? applyFinishCropState(state, true) : state;
  return {
    ...base,
    ...selectionOnPage(base.history.present, page, base.selectedIds),
    guides: [],
  };
}

/** Creates non-destructive click-away crop controls keeping handles active across adjustments. */
export function createCropDraftControls(
  setState: Dispatch<SetStateAction<EditorHookState>>,
  activeItem: LayoutPlacement | null,
  leaveComparison: () => void,
) {
  const pushDraftCrop = (
    update: (crop: NormalizedCropRect) => NormalizedCropRect,
    asGesture = false,
  ) =>
    setState((s) => {
      if (!s.cropDraft) return s;
      const nextCrop = update(s.cropDraft.crop);
      const useReplace = asGesture && s.gestureActive && s.gesturePushed;
      const history = useReplace
        ? replacePresentSnapshot(s.cropDraft.history, nextCrop)
        : pushHistorySnapshot(s.cropDraft.history, nextCrop);
      return {
        ...s,
        gesturePushed: s.gestureActive ? true : s.gesturePushed,
        cropDraft: { ...s.cropDraft, crop: nextCrop, history },
      };
    });

  return {
    startCrop: () => {
      if (!activeItem) return;
      setState((s) => ({
        ...s,
        gestureActive: false,
        gesturePushed: false,
        cropDraft: {
          itemId: activeItem.id,
          crop: activeItem.transform.crop,
          history: createEditorHistory(activeItem.transform.crop),
        },
      }));
      leaveComparison();
    },
    finishCrop: (apply: boolean) => setState((s) => applyFinishCropState(s, apply)),
    endCropDragGesture: (revertGesture: boolean) =>
      setState((s) => {
        if (!s.cropDraft) return s;
        if (revertGesture && s.gesturePushed) {
          const reverted = undoHistorySnapshot(s.cropDraft.history);
          return {
            ...s,
            gestureActive: false,
            gesturePushed: false,
            cropDraft: {
              ...s.cropDraft,
              crop: reverted.present,
              history: { ...reverted, future: [] },
            },
          };
        }
        return { ...s, gestureActive: false, gesturePushed: false };
      }),
    resetCropDraft: () => pushDraftCrop(() => DEFAULT_IMAGE_TRANSFORM.crop),
    dragCropDraft: (
      handle: CropHandle,
      dx: number,
      dy: number,
      aspect: number,
      baseCrop?: NormalizedCropRect,
      asGesture = false,
    ) =>
      pushDraftCrop(
        (crop) => applyNinePointCropDrag(baseCrop ?? crop, handle, dx, dy, aspect),
        asGesture,
      ),
    toggleCropAspectLock: (locked: boolean, aspect: number) =>
      pushDraftCrop((crop) => setCropAspectLock(crop, locked, aspect)),
  };
}
