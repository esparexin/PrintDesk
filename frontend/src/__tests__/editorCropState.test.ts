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
  resizeItemInDoc,
  toggleAspectLockInDoc,
} from '../lib/editor/editorStateActions';
import { DEFAULT_SHEET_CANVAS, type EditorDocumentSnapshot } from '../lib/editor/editorDocHelpers';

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
  it('applies passport preset atomically without losing presetId, aspectLock, or dimensions', () => {
    const doc = applyPresetToDoc(makeDoc(), ['pl-1'], 'passport_35x45', 35, 45, 4 / 3);
    const updated = doc.items[0]!;
    expect(updated.widthMm).toBe(35);
    expect(updated.heightMm).toBe(45);
    expect(updated.transform.crop.presetId).toBe('passport_35x45');
    expect(updated.transform.crop.aspectLocked).toBe(true);
    expect(updated.transform.crop.targetAspectRatio).toBeCloseTo(35 / 45, 4);
  });

  it('edits freeform and preset crops without moving or resizing the print frame', () => {
    const start = makeDoc();
    const step1 = applyCropDragToDoc(start, ['pl-1'], 'se', -0.25, -0.25, 4 / 3);
    expect(step1.items[0]!.transform.crop.width).toBeCloseTo(0.75, 4);
    expect(step1.items[0]!.widthMm).toBe(80);

    const step2 = applyCropDragToDoc(step1, ['pl-1'], 'nw', 0.25, 0.25, 4 / 3);
    expect(step2.items[0]!.transform.crop.x).toBeCloseTo(0.25, 4);
    expect(step2.items[0]!.xMm).toBe(20);

    const locked = applyPresetToDoc(makeDoc(), ['pl-1'], 'passport_35x45', 35, 45, 4 / 3);
    const dragged = applyCropDragToDoc(locked, ['pl-1'], 'se', -0.1, -0.1, 4 / 3);
    expect(dragged.items[0]!.widthMm).toBe(35);
    expect(dragged.items[0]!.heightMm).toBe(45);
  });

  it('preserves the source crop, fitting and zoom on physical resize', () => {
    const doc = toggleAspectLockInDoc(makeDoc({ imageFit: 'fit' }), ['pl-1'], true, 4 / 3);
    const item = doc.items[0]!;
    expect(item.transform.crop.aspectLocked).toBe(true);
    const resized = resizeItemInDoc(doc, item.id, { ...item, widthMm: 100, heightMm: 200 })
      .items[0]!;
    expect(resized).toMatchObject({ widthMm: 100, heightMm: 200, imageFit: 'fit' });
    expect(resized.transform).toBe(item.transform);
  });
});
