import {
  DEFAULT_IMAGE_TRANSFORM,
  type LayoutPlacement,
  type NormalizedCropRect,
} from '@printdesk/contracts';
import {
  applyCropToPlacementRect,
  applyNinePointCropDrag,
  setCropAspectLock,
  type CropHandle,
} from '@printdesk/editor-core';
import type { Dispatch, SetStateAction } from 'react';
import { mapSelectedItemsInDoc } from './editorStateActions';
import { commitEditorHookStep, type EditorHookState } from './editorStateHistory';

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

function applyCropToItem(
  state: EditorHookState,
  itemId: string,
  nextCrop: NormalizedCropRect,
): EditorHookState {
  const doc = mapSelectedItemsInDoc(state.history.present, [itemId], (item) => {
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
  });
  return commitEditorHookStep({ ...state, cropDraft: null }, { doc }, false);
}

/** Creates non-destructive immediate-commit inline crop controls with drag cancellation and undo. */
export function createCropDraftControls(
  setState: Dispatch<SetStateAction<EditorHookState>>,
  activeItem: LayoutPlacement | null,
  leaveComparison: () => void,
) {
  return {
    startCrop: () => {
      if (!activeItem) return;
      setState((s) => ({ ...s, cropModeItemId: activeItem.id, cropDraft: null }));
      leaveComparison();
    },
    exitCropMode: () =>
      setState((s) =>
        s.cropModeItemId || s.cropDraft ? { ...s, cropModeItemId: null, cropDraft: null } : s,
      ),
    dragCropDraft: (
      handle: CropHandle,
      dx: number,
      dy: number,
      aspect: number,
      baseCrop?: NormalizedCropRect,
    ) =>
      setState((s) => {
        const itemId = s.cropModeItemId ?? activeItem?.id;
        const target = itemId ? s.history.present.items.find((i) => i.id === itemId) : undefined;
        if (!itemId || !target) return s;
        const base = baseCrop ?? s.cropDraft?.crop ?? target.transform.crop;
        return {
          ...s,
          cropModeItemId: itemId,
          cropDraft: { itemId, crop: applyNinePointCropDrag(base, handle, dx, dy, aspect) },
        };
      }),
    endCropDrag: (commit: boolean) =>
      setState((s) => {
        if (!s.cropDraft) return s;
        if (!commit) return { ...s, cropDraft: null };
        return applyCropToItem(s, s.cropDraft.itemId, s.cropDraft.crop);
      }),
    nudgeCrop: (handle: CropHandle, dx: number, dy: number, aspect: number) =>
      setState((s) => {
        const itemId = s.cropModeItemId ?? activeItem?.id;
        const target = itemId ? s.history.present.items.find((i) => i.id === itemId) : undefined;
        if (!itemId || !target) return s;
        const nextCrop = applyNinePointCropDrag(target.transform.crop, handle, dx, dy, aspect);
        return applyCropToItem(s, itemId, nextCrop);
      }),
    resetCrop: () =>
      setState((s) => {
        const itemId = s.cropModeItemId ?? activeItem?.id;
        return itemId ? applyCropToItem(s, itemId, DEFAULT_IMAGE_TRANSFORM.crop) : s;
      }),
    toggleCropAspectLock: (locked: boolean, aspect: number) =>
      setState((s) => {
        const itemId = s.cropModeItemId ?? activeItem?.id;
        const target = itemId ? s.history.present.items.find((i) => i.id === itemId) : undefined;
        if (!itemId || !target) return s;
        const nextCrop = setCropAspectLock(target.transform.crop, locked, aspect);
        return applyCropToItem(s, itemId, nextCrop);
      }),
  };
}
