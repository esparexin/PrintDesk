import type {
  ImageAdjustments,
  ImageTransform,
  LayoutPlacement,
  SheetCanvasSpec,
} from '@printdesk/contracts';
import * as ec from '@printdesk/editor-core';
import * as pe from '@printdesk/print-engine';
import { createPlacementId, type EditorDocumentSnapshot } from './editorDocHelpers';

export function mapSelectedItemsInDoc(
  doc: EditorDocumentSnapshot,
  selectedIds: readonly string[],
  updater: (item: LayoutPlacement) => LayoutPlacement,
): EditorDocumentSnapshot {
  if (selectedIds.length === 0) return doc;
  const set = new Set(selectedIds);
  return {
    ...doc,
    items: doc.items.map((item) => (set.has(item.id) ? updater(item) : item)),
  };
}

export function applyCropDragToDoc(
  doc: EditorDocumentSnapshot,
  selectedIds: readonly string[],
  handle: ec.CropHandle,
  dx: number,
  dy: number,
  imgRatio: number,
  fullRect?: ec.SheetRectMm,
): EditorDocumentSnapshot {
  return mapSelectedItemsInDoc(doc, selectedIds, (item) => {
    const prevFull = fullRect ?? ec.computeCropFullSheetRect(item, item.transform.crop);
    const nextCrop = ec.applyNinePointCropDrag(item.transform.crop, handle, dx, dy, imgRatio);
    const nextBox = nextCrop.aspectLocked
      ? { xMm: item.xMm, yMm: item.yMm, widthMm: item.widthMm, heightMm: item.heightMm }
      : pe.clampPlacementToSheet(
          { ...item, ...ec.computePlacementBoxFromCrop(prevFull, nextCrop) },
          doc.canvasSpec,
        );
    return { ...item, ...nextBox, transform: { ...item.transform, crop: nextCrop } };
  });
}

export function applyPresetToDoc(
  doc: EditorDocumentSnapshot,
  selectedIds: readonly string[],
  presetId: string,
  widthMm: number | null,
  heightMm: number | null,
  imgRatio: number,
): EditorDocumentSnapshot {
  return mapSelectedItemsInDoc(doc, selectedIds, (item) => {
    if (!widthMm || !heightMm) {
      return {
        ...item,
        transform: {
          ...item.transform,
          crop: { ...item.transform.crop, presetId, aspectLocked: false, targetAspectRatio: null },
        },
      };
    }
    const clamped = pe.clampPlacementToSheet({ ...item, widthMm, heightMm }, doc.canvasSpec);
    return {
      ...clamped,
      transform: {
        ...item.transform,
        crop: ec.snapCropToAspectRatio(
          { ...item.transform.crop, presetId },
          clamped.widthMm / Math.max(1, clamped.heightMm),
          imgRatio,
        ),
      },
    };
  });
}

export function toggleAspectLockInDoc(
  doc: EditorDocumentSnapshot,
  selectedIds: readonly string[],
  locked: boolean,
  imgRatio: number,
): EditorDocumentSnapshot {
  return mapSelectedItemsInDoc(doc, selectedIds, (item) => ({
    ...item,
    transform: {
      ...item.transform,
      crop: locked
        ? ec.snapCropToAspectRatio(
            item.transform.crop,
            item.widthMm / Math.max(1, item.heightMm),
            imgRatio,
          )
        : {
            ...item.transform.crop,
            aspectLocked: false,
            targetAspectRatio: null,
            presetId: 'freeform',
          },
    },
  }));
}

export function resizeSelectedInDoc(
  doc: EditorDocumentSnapshot,
  selectedIds: readonly string[],
  widthMm: number,
  heightMm: number,
  imgRatio: number,
): EditorDocumentSnapshot {
  return mapSelectedItemsInDoc(doc, selectedIds, (item) => {
    const clamped = pe.clampPlacementToSheet({ ...item, widthMm, heightMm }, doc.canvasSpec);
    const crop = clamped.transform.crop.aspectLocked
      ? ec.snapCropToAspectRatio(
          clamped.transform.crop,
          clamped.widthMm / Math.max(1, clamped.heightMm),
          imgRatio,
        )
      : clamped.transform.crop;
    return { ...clamped, transform: { ...clamped.transform, crop } };
  });
}

export function moveItemInDoc(
  doc: EditorDocumentSnapshot,
  id: string,
  xMm: number,
  yMm: number,
): { doc: EditorDocumentSnapshot; guides: pe.SnapGuideLine[] } {
  const target = doc.items.find((i) => i.id === id);
  if (!target) return { doc, guides: [] };
  const samePage = doc.items.filter((i) => i.pageIndex === target.pageIndex);
  const snapped = pe.snapPlacementToGuides({ ...target, xMm, yMm }, samePage, doc.canvasSpec);
  return {
    doc: { ...doc, items: doc.items.map((i) => (i.id === id ? snapped.placement : i)) },
    guides: snapped.guides,
  };
}

export function autoArrangeInDoc(
  doc: EditorDocumentSnapshot,
  selectedIds: readonly string[],
  mode: { kind: 'count'; copiesPerTemplate: number } | { kind: 'fill_page' },
): { doc: EditorDocumentSnapshot; ids: string[] } {
  const selected = doc.items.filter((i) => selectedIds.includes(i.id));
  const templates = selected.length > 0 ? selected : doc.items;
  const next = pe.autoArrangeItemsOnSheet(templates, doc.canvasSpec, mode, createPlacementId);
  return {
    doc: { canvasSpec: { ...doc.canvasSpec, pageCount: next.pageCount }, items: next.items },
    ids: next.items[0] ? [next.items[0].id] : [],
  };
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

export function getPlacementBoxStyle(rect: ec.SheetRectMm, canvasSpec: SheetCanvasSpec) {
  return {
    left: `${(rect.xMm / canvasSpec.widthMm) * 100}%`,
    top: `${(rect.yMm / canvasSpec.heightMm) * 100}%`,
    width: `${(rect.widthMm / canvasSpec.widthMm) * 100}%`,
    height: `${(rect.heightMm / canvasSpec.heightMm) * 100}%`,
  };
}

export function getSheetSurfaceStyle(canvasSpec: SheetCanvasSpec) {
  const ratio = (canvasSpec.widthMm / Math.max(1, canvasSpec.heightMm)).toFixed(4);
  return {
    aspectRatio: `${canvasSpec.widthMm} / ${canvasSpec.heightMm}`,
    width: `min(100%, 600px, calc(66dvh * ${ratio}))`,
  };
}

export function getSnapGuideStyle(axis: 'x' | 'y', posMm: number, canvasSpec: SheetCanvasSpec) {
  const span = axis === 'x' ? canvasSpec.widthMm : canvasSpec.heightMm;
  return { [axis === 'x' ? 'left' : 'top']: `${(posMm / span) * 100}%` };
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
  const nextSpec = { ...doc.canvasSpec, ...patch };
  return {
    canvasSpec: nextSpec,
    items: doc.items.map((i) => pe.clampPlacementToSheet(i, nextSpec)),
  };
}
