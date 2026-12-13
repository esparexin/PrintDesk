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
      imageFit: 'fill',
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

export function resizeItemInDoc(
  doc: EditorDocumentSnapshot,
  id: string,
  size: ec.SheetRectMm,
): EditorDocumentSnapshot {
  return mapSelectedItemsInDoc(doc, [id], (current) => {
    const { xMm, yMm, widthMm, heightMm } = pe.clampPlacementToSheet(
      { ...current, ...size },
      doc.canvasSpec,
    );
    return current.widthMm === widthMm &&
      current.heightMm === heightMm &&
      current.xMm === xMm &&
      current.yMm === yMm
      ? current
      : { ...current, xMm, yMm, widthMm, heightMm };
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
  mode: pe.SheetArrangeMode,
  pageIndex: number,
) {
  const next = pe.autoArrangeItemsOnSheet(
    doc.items,
    doc.canvasSpec,
    mode,
    createPlacementId,
    pageIndex,
    selectedIds,
  );
  return {
    doc: { canvasSpec: { ...doc.canvasSpec, pageCount: next.pageCount }, items: next.items },
    arrangeLimited: next.limited,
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

export function perspectiveFromTiltPercent(percent: number): ImageTransform['perspective'] {
  const d = percent / 100;
  return { tl: { x: d, y: 0 }, tr: { x: 1 - d, y: 0 }, br: { x: 1, y: 1 }, bl: { x: 0, y: 1 } };
}

export function resolveStageView(
  activeItem: LayoutPlacement | null,
  naturalSize: { naturalWidth: number; naturalHeight: number } | undefined,
  canvasSpec: SheetCanvasSpec,
  cropping: boolean,
  brushMode: string,
  blocked: boolean,
  pageItemCount: number,
  activePageIndex: number,
) {
  const imageAspect = naturalSize ? naturalSize.naturalWidth / naturalSize.naturalHeight : 1;
  const brushOn =
    brushMode !== 'off' && activeItem?.background && activeItem.background.mode !== 'original';
  const tool = cropping ? ('crop' as const) : brushOn ? ('brush' as const) : null;
  const sourcePreview =
    activeItem && naturalSize && !blocked && tool
      ? {
          itemId: activeItem.id,
          tool,
          fullRect: ec.fitSourceToSheet(imageAspect, canvasSpec.widthMm, canvasSpec.heightMm),
        }
      : null;
  const title =
    sourcePreview?.tool === 'crop'
      ? 'Crop source photo'
      : sourcePreview?.tool === 'brush'
        ? 'Refine background on source photo'
        : `${canvasSpec.widthMm}×${canvasSpec.heightMm} mm sheet`;
  const subtitle = sourcePreview
    ? null
    : activeItem
      ? `Selected ${activeItem.widthMm}×${activeItem.heightMm} mm`
      : `${pageItemCount} on page ${activePageIndex + 1}`;
  return { imageAspect, sourcePreview, header: { title, subtitle } };
}
