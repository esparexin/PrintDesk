import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BACKGROUND_SPEC,
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_IMAGE_TRANSFORM,
  type LayoutPlacement,
} from '@printdesk/contracts';
import {
  applyCropDragToDoc,
  applyPresetToDoc,
  resizeSelectedInDoc,
  toggleAspectLockInDoc,
} from '../lib/editor/editorStateActions';
import { DEFAULT_SHEET_CANVAS, type EditorDocumentSnapshot } from '../lib/editor/editorDocHelpers';
import { resolveRenderTransform } from '../lib/editor/perspectiveWarp';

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

describe('editor functional state transitions & Before/After render transform', () => {
  it('applies passport preset atomically without losing presetId, aspectLock, or dimensions', () => {
    const doc = applyPresetToDoc(makeDoc(), ['pl-1'], 'passport_35x45', 35, 45, 4 / 3);
    const updated = doc.items[0]!;
    expect(updated.widthMm).toBe(35);
    expect(updated.heightMm).toBe(45);
    expect(updated.transform.crop.presetId).toBe('passport_35x45');
    expect(updated.transform.crop.aspectLocked).toBe(true);
    expect(updated.transform.crop.targetAspectRatio).toBeCloseTo(35 / 45, 4);
  });

  it('updates both crop and sheet placement box cumulatively in freeform mode and locks ratio in preset mode', () => {
    const start = makeDoc();
    const step1 = applyCropDragToDoc(start, ['pl-1'], 'se', -0.25, -0.25, 4 / 3);
    expect(step1.items[0]!.transform.crop.width).toBeCloseTo(0.75, 4);
    expect(step1.items[0]!.widthMm).toBeCloseTo(60, 1);

    const step2 = applyCropDragToDoc(step1, ['pl-1'], 'nw', 0.25, 0.25, 4 / 3);
    expect(step2.items[0]!.transform.crop.x).toBeCloseTo(0.25, 4);
    expect(step2.items[0]!.xMm).toBeCloseTo(40, 1);

    // Locked preset keeps placement box at 35x45 while zooming/cropping inside
    const locked = applyPresetToDoc(makeDoc(), ['pl-1'], 'passport_35x45', 35, 45, 4 / 3);
    const dragged = applyCropDragToDoc(locked, ['pl-1'], 'se', -0.1, -0.1, 4 / 3);
    expect(dragged.items[0]!.widthMm).toBe(35);
    expect(dragged.items[0]!.heightMm).toBe(45);
  });

  it('toggles crop aspect lock and resizes physical dimensions synchronously', () => {
    const doc = toggleAspectLockInDoc(makeDoc(), ['pl-1'], true, 4 / 3);
    expect(doc.items[0]!.transform.crop.aspectLocked).toBe(true);
    const resized = resizeSelectedInDoc(doc, ['pl-1'], 30, 40, 4 / 3);
    expect(resized.items[0]!.widthMm).toBe(30);
    expect(resized.items[0]!.heightMm).toBe(40);
    expect(resized.items[0]!.transform.crop.targetAspectRatio).toBeCloseTo(30 / 40, 4);
  });

  it('resets crop and transform cleanly in Before/After and shows full source in crop preview mode', () => {
    const cropped = {
      ...DEFAULT_IMAGE_TRANSFORM,
      rotationDeg: 18,
      crop: {
        x: 0.2,
        y: 0.2,
        width: 0.4,
        height: 0.4,
        aspectLocked: true,
        targetAspectRatio: 1,
        presetId: 'p',
      },
    };
    const before = resolveRenderTransform(cropped, true, false);
    expect(before.rotationDeg).toBe(0);
    expect(before.crop).toEqual({ ...DEFAULT_IMAGE_TRANSFORM.crop, aspectLocked: false });

    const preview = resolveRenderTransform(cropped, false, true);
    expect(preview.rotationDeg).toBe(18);
    expect(preview.crop.width).toBe(1);
    expect(preview.crop.aspectLocked).toBe(true);
  });
});
