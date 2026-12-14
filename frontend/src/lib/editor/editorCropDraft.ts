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

export function createCropDraftControls(
  setState: Dispatch<SetStateAction<EditorHookState>>,
  activeItem: LayoutPlacement | null,
  leaveComparison: () => void,
) {
  const edit = (update: (crop: NormalizedCropRect) => NormalizedCropRect) =>
    setState((s) =>
      s.cropDraft ? { ...s, cropDraft: { ...s.cropDraft, crop: update(s.cropDraft.crop) } } : s,
    );
  return {
    startCrop: () => {
      if (!activeItem) return;
      setState((s) => ({
        ...s,
        cropDraft: { itemId: activeItem.id, crop: activeItem.transform.crop },
      }));
      leaveComparison();
    },
    finishCrop: (apply: boolean) =>
      setState((s) => {
        if (!s.cropDraft) return s;
        const clear = { ...s, cropDraft: null };
        if (!apply) return clear;
        const { itemId, crop } = s.cropDraft;
        const doc = mapSelectedItemsInDoc(s.history.present, [itemId], (item) => {
          if (crop === item.transform.crop) return item;
          const nextRect =
            crop.presetId === 'freeform' && (item.imageFit ?? 'fit') === 'fit'
              ? applyCropToPlacementRect(item, item.transform.crop, crop, {
                  rotationDeg: item.transform.rotationDeg,
                  flipX: item.transform.flipX,
                  flipY: item.transform.flipY,
                })
              : {};
          return { ...item, ...nextRect, transform: { ...item.transform, crop } };
        });
        return commitEditorHookStep(clear, { doc }, false);
      }),
    resetCropDraft: () => edit(() => DEFAULT_IMAGE_TRANSFORM.crop),
    dragCropDraft: (
      handle: CropHandle,
      dx: number,
      dy: number,
      aspect: number,
      baseCrop?: NormalizedCropRect,
    ) => edit((crop) => applyNinePointCropDrag(baseCrop ?? crop, handle, dx, dy, aspect)),
    toggleCropAspectLock: (locked: boolean, aspect: number) =>
      edit((crop) => setCropAspectLock(crop, locked, aspect)),
  };
}
