import {
  MIN_PHOTO_FRAME_MM,
  type ImageAdjustments,
  type ImageTransform,
  type LayoutPlacement,
  type SheetCanvasSpec,
} from '@printdesk/contracts';
import * as ec from '@printdesk/editor-core';
import * as pe from '@printdesk/print-engine';
import { createPlacementId, type EditorDocumentSnapshot } from './editorDocHelpers';
export {
  getPlacementBoxStyle,
  getSheetSurfaceStyle,
  getSnapGuideStyle,
  moveItemInDoc,
  moveItemsFromOriginsInDoc,
  moveSelectedByInDoc,
  type GroupMoveRequest,
} from './editorPlacementMoves';

export function mapSelectedItemsInDoc(
  doc: EditorDocumentSnapshot,
  selectedIds: readonly string[],
  updater: (item: LayoutPlacement) => LayoutPlacement,
): EditorDocumentSnapshot {
  if (selectedIds.length === 0) return doc;
  const set = new Set(selectedIds);
  const items = doc.items.map((item) => (set.has(item.id) ? updater(item) : item));
  return items.every((item, index) => item === doc.items[index]) ? doc : { ...doc, items };
}

export function applyPresetToDoc(
  doc: EditorDocumentSnapshot,
  selectedIds: readonly string[],
  presetId: string,
  widthMm: number | null,
  heightMm: number | null,
  imgRatio: number,
  strategy: ec.PresetFitStrategy = 'crop_to_preset',
): EditorDocumentSnapshot {
  return mapSelectedItemsInDoc(doc, selectedIds, (item) => {
    if (!widthMm || !heightMm) {
      return {
        ...item,
        imageFit: undefined,
        resizeAspectLocked: true,
        transform: {
          ...item.transform,
          crop: { ...item.transform.crop, presetId, aspectLocked: false, targetAspectRatio: null },
        },
      };
    }
    const sized = ec.computePresetImageSizing({
      currentRect: item,
      naturalWidth: Math.max(0.05, imgRatio),
      naturalHeight: 1,
      crop: item.transform.crop,
      presetId,
      presetWidthMm: widthMm,
      presetHeightMm: heightMm,
      strategy,
    });
    return {
      ...item,
      ...sized.rect,
      imageFit: undefined,
      resizeAspectLocked: true,
      transform: {
        ...item.transform,
        zoom: 1,
        panX: 0,
        panY: 0,
        crop: sized.crop,
      },
    };
  });
}

export function resizeItemInDoc(
  doc: EditorDocumentSnapshot,
  id: string,
  size: ec.SheetRectMm,
): EditorDocumentSnapshot {
  const clampRange = (v: number, min: number, max: number) =>
    Number(Math.min(max, Math.max(min, v)).toFixed(2));
  return mapSelectedItemsInDoc(doc, [id], (current) => {
    const xMm = clampRange(size.xMm, -500, 1500);
    const yMm = clampRange(size.yMm, -500, 1500);
    const widthMm = clampRange(size.widthMm, MIN_PHOTO_FRAME_MM, 1000);
    const heightMm = clampRange(size.heightMm, MIN_PHOTO_FRAME_MM, 1000);
    return current.widthMm === widthMm &&
      current.heightMm === heightMm &&
      current.xMm === xMm &&
      current.yMm === yMm
      ? current
      : { ...current, xMm, yMm, widthMm, heightMm };
  });
}

export function resizeFrameAxisInDoc(
  doc: EditorDocumentSnapshot,
  item: LayoutPlacement,
  axis: 'widthMm' | 'heightMm',
  mm: number,
  aspectRatio?: number,
): EditorDocumentSnapshot {
  return resizeItemInDoc(doc, item.id, {
    ...item,
    ...pe.sizePhotoFrame(item, axis, mm, { widthMm: 1000, heightMm: 1000 }, true, aspectRatio),
  });
}

export function cloneIntoDoc(
  doc: EditorDocumentSnapshot,
  src: readonly LayoutPlacement[],
  targetPage?: number,
): { doc: EditorDocumentSnapshot; ids: string[] } {
  if (src.length === 0) return { doc, ids: [] };
  const clones = ec
    .clonePlacementsWithNewIds(src, createPlacementId, {
      ...(targetPage !== undefined ? { targetPageIndex: targetPage } : {}),
      startZIndex: doc.items.length,
    })
    .map((c) => pe.clampPlacementToSheet(c, doc.canvasSpec));
  return { doc: { ...doc, items: [...doc.items, ...clones] }, ids: clones.map((c) => c.id) };
}

export function deleteSelectedInDoc(
  doc: EditorDocumentSnapshot,
  selectedIds: readonly string[],
): { doc: EditorDocumentSnapshot; ids: string[] } {
  const set = new Set(selectedIds);
  const remaining = doc.items.filter((i) => !set.has(i.id));
  if (remaining.length === 0 || remaining.length === doc.items.length) return { doc, ids: [] };
  return { doc: { ...doc, items: remaining }, ids: [remaining[0]!.id] };
}

export function updateTransformInDoc(
  doc: EditorDocumentSnapshot,
  selectedIds: readonly string[],
  patch: Partial<ImageTransform>,
): EditorDocumentSnapshot {
  return mapSelectedItemsInDoc(doc, selectedIds, (i) => ({
    ...i,
    transform: ec.clampImageTransform({ ...i.transform, ...patch }),
  }));
}

export function updateAdjustmentsInDoc(
  doc: EditorDocumentSnapshot,
  selectedIds: readonly string[],
  patch: Partial<ImageAdjustments>,
): EditorDocumentSnapshot {
  return mapSelectedItemsInDoc(doc, selectedIds, (i) => ({
    ...i,
    adjustments: ec.mergeBatchAdjustments(i.adjustments, patch),
  }));
}

export function updateCanvasSpecInDoc(
  doc: EditorDocumentSnapshot,
  patch: Partial<SheetCanvasSpec>,
): EditorDocumentSnapshot {
  return {
    ...doc,
    canvasSpec: { ...doc.canvasSpec, ...patch },
  };
}

export function perspectiveFromTiltPercent(percent: number): ImageTransform['perspective'] {
  const d = percent / 100;
  return { tl: { x: d, y: 0 }, tr: { x: 1 - d, y: 0 }, br: { x: 1, y: 1 }, bl: { x: 0, y: 1 } };
}

export function rotateSelectedBy90InDoc(
  doc: EditorDocumentSnapshot,
  selectedIds: readonly string[],
  direction: 'cw' | 'ccw',
): EditorDocumentSnapshot {
  const delta = direction === 'cw' ? 90 : -90;
  return mapSelectedItemsInDoc(doc, selectedIds, (item) => {
    let deg = (item.transform.rotationDeg + delta) % 360;
    if (deg > 180) deg -= 360;
    if (deg <= -180) deg += 360;
    return { ...item, transform: ec.clampImageTransform({ ...item.transform, rotationDeg: deg }) };
  });
}

export function fitToPaperInDoc(
  doc: EditorDocumentSnapshot,
  selectedIds: readonly string[],
  getAssetSize: (assetId: string) => { naturalWidth: number; naturalHeight: number } | undefined,
): EditorDocumentSnapshot {
  return mapSelectedItemsInDoc(doc, selectedIds, (item) => {
    const size = getAssetSize(item.assetId);
    const nextRect = ec.computeFitToPaperPlacementRect({
      currentRect: item,
      naturalWidth: size?.naturalWidth,
      naturalHeight: size?.naturalHeight,
      crop: item.transform.crop,
      rotationDeg: item.transform.rotationDeg,
      canvasSpec: doc.canvasSpec,
    });
    return {
      ...item,
      ...nextRect,
      imageFit: undefined,
      resizeAspectLocked: true,
      transform: {
        ...item.transform,
        zoom: 1,
        panX: 0,
        panY: 0,
        crop: {
          ...item.transform.crop,
          presetId: 'freeform',
          aspectLocked: false,
          targetAspectRatio: null,
        },
      },
    };
  });
}

export function alignSelectedInDoc(
  doc: EditorDocumentSnapshot,
  selectedIds: readonly string[],
  alignment: ec.SheetAlignmentAction,
): EditorDocumentSnapshot {
  const items = ec.alignPlacementsToSheet(doc.items, selectedIds, doc.canvasSpec, alignment);
  return items.every((item, idx) => item === doc.items[idx]) ? doc : { ...doc, items };
}
