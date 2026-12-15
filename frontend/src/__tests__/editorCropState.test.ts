import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BACKGROUND_SPEC,
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_IMAGE_TRANSFORM,
  type LayoutPlacement,
} from '@printdesk/contracts';
import { setCropAspectLock, undoHistorySnapshot } from '@printdesk/editor-core';
import {
  applyPresetToDoc,
  moveItemInDoc,
  resizeItemInDoc,
  rotateSelectedBy90InDoc,
  updateCanvasSpecInDoc,
  updateTransformInDoc,
} from '../lib/editor/editorStateActions';
import { getRotatedHandleCursor, mapVisualCropHandle } from '../lib/editor/canvasRotationDrag';
import { resolvePassportAlignedPlacement } from '../lib/editor/editorAiActions';
import {
  applyFinishCropState,
  createCropDraftControls,
  stepEditorOrCropHistory,
} from '../lib/editor/editorCropDraft';
import {
  createEditorHookState,
  selectionOnPage,
  stepEditorHookHistory,
} from '../lib/editor/editorStateHistory';
import {
  DEFAULT_SHEET_CANVAS,
  resolveStageView,
  type EditorDocumentSnapshot,
} from '../lib/editor/editorDocHelpers';

function makeDoc(overrides?: Partial<LayoutPlacement>): EditorDocumentSnapshot {
  const item: LayoutPlacement = {
    id: 'pl-1',
    fileId: 'file-1',
    assetId: 'asset-1',
    pageIndex: 0,
    xMm: 20,
    yMm: 20,
    widthMm: 80,
    heightMm: 60,
    zIndex: 0,
    transform: structuredClone(DEFAULT_IMAGE_TRANSFORM),
    adjustments: { ...DEFAULT_IMAGE_ADJUSTMENTS },
    background: { ...DEFAULT_BACKGROUND_SPEC },
    ...overrides,
  };
  return { canvasSpec: { ...DEFAULT_SHEET_CANVAS }, items: [item] };
}

describe('editor crop and physical frame state', () => {
  it('applies preset dimensions immediately with non-destructive crop without altering other photos', () => {
    const base = makeDoc();
    const sibling: LayoutPlacement = { ...base.items[0]!, id: 'pl-2', xMm: 110, yMm: 20 };
    const twoPhotoDoc = { ...base, items: [base.items[0]!, sibling] };

    const croppedDoc = applyPresetToDoc(twoPhotoDoc, ['pl-1'], 'passport_2x2', 50.8, 50.8, 4 / 3);
    const cropped = croppedDoc.items[0]!;
    expect(cropped.widthMm).toBe(50.8);
    expect(cropped.heightMm).toBe(50.8);
    expect(cropped.transform.crop.presetId).toBe('passport_2x2');
    expect(cropped.transform.crop.aspectLocked).toBe(true);
    expect(cropped.transform.crop.targetAspectRatio).toBeCloseTo(1, 4);
    expect(cropped.transform.crop.width).toBeCloseTo(0.75, 4);
    expect(cropped.transform.crop.height).toBe(1);
    expect(croppedDoc.items[1]).toBe(sibling);
  });

  it('applies freeform crop proportionally in one undo step and cancels cleanly', () => {
    const doc = makeDoc();
    let state = createEditorHookState(doc);
    const controls = createCropDraftControls(
      (update) => {
        state = typeof update === 'function' ? update(state) : update;
      },
      doc.items[0]!,
      () => undefined,
    );
    controls.startCrop();
    expect(state.cropDraft?.itemId).toBe('pl-1');
    controls.dragCropDraft('se', -0.25, -0.25, 4 / 3);
    controls.endCropDragGesture(false);
    // Mouse release keeps crop draft active without committing to document
    expect(state.cropDraft).not.toBeNull();
    expect(state.history.present).toBe(doc);
    // Escape cancels unapplied draft adjustments cleanly
    controls.finishCrop(false);
    expect(state.history.present).toBe(doc);
    expect(state.history.past).toHaveLength(0);
    expect(state.cropDraft).toBeNull();

    // Multiple adjustments + draft undo/redo + click-away/Enter apply in one document undo step
    controls.startCrop();
    controls.dragCropDraft('se', -0.25, -0.25, 4 / 3);
    controls.endCropDragGesture(false);
    controls.dragCropDraft('nw', 0.25, 0.25, 4 / 3);
    controls.endCropDragGesture(false);
    expect(state.history.present).toBe(doc);

    state = stepEditorOrCropHistory(state, 'undo');
    expect(state.cropDraft?.crop).toMatchObject({ x: 0, width: 0.75, height: 0.75 });
    state = stepEditorOrCropHistory(state, 'redo');
    expect(state.cropDraft?.crop).toMatchObject({ x: 0.25, width: 0.5, height: 0.5 });

    state = applyFinishCropState(state, true);
    expect(state.cropDraft).toBeNull();
    expect(state.history.past).toHaveLength(1);
    expect(state.history.present.items[0]).toMatchObject({
      xMm: 40,
      yMm: 35,
      widthMm: 40,
      heightMm: 30,
      transform: { crop: { x: 0.25, width: 0.5, height: 0.5 } },
    });
    expect(stepEditorHookHistory(state, undoHistorySnapshot).history.present).toBe(doc);
  });

  it('resolves selection on the next visible page without mutating placements', () => {
    const doc = makeDoc();
    const original = doc.items[0]!;
    const nextPage = { ...original, id: 'other-page', pageIndex: 1 };
    const initial = {
      canvasSpec: { ...doc.canvasSpec, pageCount: 2 },
      items: [original, nextPage],
    };
    expect(selectionOnPage(initial, 1, [original.id]).selectedIds).toEqual([nextPage.id]);
  });

  it('preserves the source crop, fitting and zoom on physical resize', () => {
    const doc = makeDoc({
      imageFit: 'fit',
      transform: {
        ...DEFAULT_IMAGE_TRANSFORM,
        crop: setCropAspectLock(DEFAULT_IMAGE_TRANSFORM.crop, true, 4 / 3),
      },
    });
    const item = doc.items[0]!;
    expect(item.transform.crop.aspectLocked).toBe(true);
    const resized = resizeItemInDoc(doc, item.id, { ...item, widthMm: 100, heightMm: 200 })
      .items[0]!;
    expect(resized).toMatchObject({ widthMm: 100, heightMm: 200, imageFit: 'fit' });
    expect(resized.transform).toBe(item.transform);
  });

  it('rotates 90° CW/CCW preserving proportions, supports Alt snap bypass, inline crop stage, and rotated cursors', () => {
    const doc = makeDoc({
      transform: { ...DEFAULT_IMAGE_TRANSFORM, rotationDeg: 135 },
    });
    const cw = rotateSelectedBy90InDoc(doc, ['pl-1'], 'cw');
    expect(cw.items[0]!.transform.rotationDeg).toBe(-135);
    expect(cw.items[0]!.widthMm).toBe(80);
    expect(cw.items[0]!.heightMm).toBe(60);

    const ccw = rotateSelectedBy90InDoc(cw, ['pl-1'], 'ccw');
    expect(ccw.items[0]!.transform.rotationDeg).toBe(135);

    const exactRot = updateTransformInDoc(doc, ['pl-1'], { rotationDeg: -45 });
    expect(exactRot.items[0]!.transform.rotationDeg).toBe(-45);
    expect(exactRot.items[0]!.widthMm).toBe(80);
    expect(exactRot.items[0]!.heightMm).toBe(60);
    expect(exactRot.items[0]!.transform.crop).toEqual(doc.items[0]!.transform.crop);

    const snapped = moveItemInDoc(makeDoc(), 'pl-1', 6.1, 6.2, false);
    expect(snapped.guides.length).toBeGreaterThan(0);

    const bypassed = moveItemInDoc(makeDoc(), 'pl-1', 6.1, 6.2, true);
    expect(bypassed.guides).toEqual([]);
    expect(bypassed.doc.items[0]).toMatchObject({ xMm: 6.1, yMm: 6.2 });

    const stage = resolveStageView(
      doc.items[0]!,
      { naturalWidth: 800, naturalHeight: 600 },
      doc.canvasSpec,
      true,
      'off',
      false,
      1,
      0,
    );
    expect(stage.sourcePreview).toBeNull();
    expect(stage.header.subtitle).toBe('Cropping photo in place');

    expect(getRotatedHandleCursor('n', 90)).toBe('cursor-ew-resize');
    expect(getRotatedHandleCursor('nw', 45)).toBe('cursor-ns-resize');
    expect(mapVisualCropHandle('nw', true, false)).toBe('ne');
    expect(mapVisualCropHandle('se', true, true)).toBe('nw');
  });

  it('changes paper size and orientation without resizing, moving, stretching, or cropping placed images', () => {
    const doc = makeDoc({
      xMm: 25,
      yMm: 30,
      widthMm: 180,
      heightMm: 240,
      transform: { ...DEFAULT_IMAGE_TRANSFORM, rotationDeg: 25 },
    });
    const next = updateCanvasSpecInDoc(doc, {
      presetId: 'sheet_a5',
      widthMm: 148,
      heightMm: 210,
    });
    expect(next.canvasSpec).toMatchObject({ presetId: 'sheet_a5', widthMm: 148, heightMm: 210 });
    expect(next.items[0]).toBe(doc.items[0]);

    const landscape = updateCanvasSpecInDoc(next, { widthMm: 210, heightMm: 148 });
    expect(landscape.canvasSpec).toMatchObject({
      presetId: 'sheet_a5',
      widthMm: 210,
      heightMm: 148,
    });
    expect(landscape.items[0]).toBe(doc.items[0]);
    expect(landscape.items[0]!.transform.rotationDeg).toBe(25);
  });

  it('never silently selects a face when multiple faces are detected and preserves manual orientation', () => {
    const doc = makeDoc({
      transform: { ...DEFAULT_IMAGE_TRANSFORM, rotationDeg: 90, flipX: true },
    });
    const baseArgs = {
      faces: [
        { x: 0.1, y: 0.2, width: 0.2, height: 0.25, score: 0.9 },
        { x: 0.6, y: 0.2, width: 0.2, height: 0.25, score: 0.92 },
      ],
      imageWidth: 1200,
      imageHeight: 1500,
      active: doc.items[0]!,
      canvasSpec: doc.canvasSpec,
    };
    expect(resolvePassportAlignedPlacement(baseArgs).status).toBe('multiple');
    const chosen = resolvePassportAlignedPlacement({ ...baseArgs, faceIndex: 1 });
    expect(chosen.status).toBe('aligned');
    if (chosen.status !== 'aligned') throw new Error('expected aligned face');
    expect(chosen.apply(doc.items[0]!).transform).toMatchObject({ flipX: true, rotationDeg: 90 });
  });
});
