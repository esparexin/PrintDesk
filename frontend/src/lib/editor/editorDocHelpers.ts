import {
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_IMAGE_TRANSFORM,
  EDITOR_RESOURCE_LIMITS,
  isAssetReadyForAccess,
  resolveSavedPlacementFit,
  STANDARD_PHOTO_PRESETS,
  type LayoutPlacement,
  type OperatorOrderFileDto,
  type SavedLayoutDetailDto,
  type SheetCanvasSpec,
} from '@printdesk/contracts';
import {
  clampImageTransform,
  computePassportFaceAlignment,
  computeImageFitSize,
  type NormalizedFaceDetection,
} from '@printdesk/editor-core';
import { clampPlacementToSheet, DEFAULT_SHEET_CANVAS_SPEC } from '@printdesk/print-engine';
import { createOrderSavedLayout, updateOrderSavedLayout } from '../api/savedLayouts';
import type { AdjustmentWorkerPool } from './adjustmentWorkerClient';
import { printComposedSheetViaNativeDialog } from './sheetPrintExport';
import type { EditorImageResourcePool } from './imageResourcePool';

export async function saveEditorLayoutDocument(input: {
  shopId: string;
  orderId: string;
  orderNumber: string;
  layoutId: string | null;
  layoutName: string;
  doc: EditorDocumentSnapshot;
  asNew: boolean;
}): Promise<SavedLayoutDetailDto> {
  const trimmed = input.layoutName.trim() || `${input.orderNumber} Sheet`;
  const nameToUse = input.asNew && input.layoutId ? `${trimmed} Copy` : trimmed;
  return !input.asNew && input.layoutId
    ? updateOrderSavedLayout(input.shopId, input.orderId, input.layoutId, {
        name: nameToUse,
        canvas: input.doc.canvasSpec,
        items: input.doc.items,
      })
    : createOrderSavedLayout(input.shopId, input.orderId, {
        name: nameToUse,
        canvas: input.doc.canvasSpec,
        items: input.doc.items,
      });
}

export interface EditorDocumentSnapshot {
  canvasSpec: SheetCanvasSpec;
  items: LayoutPlacement[];
}

export const DEFAULT_SHEET_CANVAS = DEFAULT_SHEET_CANVAS_SPEC;

export function createPlacementId(): string {
  return `itm_${Math.random().toString(36).slice(2, 10)}`;
}

export async function preloadInitialEditorAssets(input: {
  shopId: string;
  orderId: string;
  orderFiles: readonly OperatorOrderFileDto[];
  initialFiles: readonly OperatorOrderFileDto[];
  initialLayout: SavedLayoutDetailDto | null;
  pool: EditorImageResourcePool;
  signal: AbortSignal;
}): Promise<EditorDocumentSnapshot> {
  const needed = new Map<string, OperatorOrderFileDto>();
  for (const f of input.initialFiles) needed.set(f.assetId, f);
  if (input.initialLayout) {
    for (const item of input.initialLayout.items) {
      const matched = input.orderFiles.find(
        (f) => f.id === item.fileId && isAssetReadyForAccess(f.scanStatus),
      );
      if (matched) needed.set(matched.assetId, matched);
    }
  }
  for (const file of needed.values()) {
    if (input.signal.aborted) break;
    await input.pool.ensureAsset(input.shopId, input.orderId, file, input.signal);
  }
  return createInitialEditorSnapshot(input.initialFiles, input.pool, input.initialLayout);
}

export function buildPlacementFromFile(
  file: OperatorOrderFileDto,
  pool: EditorImageResourcePool,
  canvasSpec: SheetCanvasSpec,
  pageIndex: number,
  indexOnPage: number,
  zIndex: number,
): LayoutPlacement {
  const asset = pool.get(file.assetId);
  const natW = asset?.naturalWidth ?? 1200;
  const natH = asset?.naturalHeight ?? 900;
  const fit = computeImageFitSize({ width: natW, height: natH }, { width: 88, height: 120 }, 'fit');
  const col = indexOnPage % 2;
  const row = Math.floor(indexOnPage / 2);
  return clampPlacementToSheet(
    {
      id: createPlacementId(),
      fileId: file.id,
      assetId: file.assetId,
      pageIndex,
      xMm: canvasSpec.marginMm + col * (fit.width + canvasSpec.spacingMm),
      yMm: canvasSpec.marginMm + row * (fit.height + canvasSpec.spacingMm),
      widthMm: fit.width,
      heightMm: fit.height,
      zIndex,
      imageFit: 'fit',
      resizeAspectLocked: true,
      transform: {
        ...DEFAULT_IMAGE_TRANSFORM,
        crop: { ...DEFAULT_IMAGE_TRANSFORM.crop },
        perspective: {
          tl: { ...DEFAULT_IMAGE_TRANSFORM.perspective.tl },
          tr: { ...DEFAULT_IMAGE_TRANSFORM.perspective.tr },
          br: { ...DEFAULT_IMAGE_TRANSFORM.perspective.br },
          bl: { ...DEFAULT_IMAGE_TRANSFORM.perspective.bl },
        },
      },
      adjustments: { ...DEFAULT_IMAGE_ADJUSTMENTS },
    },
    canvasSpec,
  );
}

export function createInitialEditorSnapshot(
  selectedImageFiles: readonly OperatorOrderFileDto[],
  pool: EditorImageResourcePool,
  initialLayout: SavedLayoutDetailDto | null,
): EditorDocumentSnapshot {
  if (initialLayout) {
    return {
      canvasSpec: initialLayout.canvas,
      items: initialLayout.items.slice(0, EDITOR_RESOURCE_LIMITS.maxItemsPerLayout).map((item) => ({
        ...item,
        imageFit: resolveSavedPlacementFit(item),
      })),
    };
  }
  const perPage = 4;
  const items = selectedImageFiles
    .slice(0, EDITOR_RESOURCE_LIMITS.maxItemsPerLayout)
    .map((file, idx) =>
      buildPlacementFromFile(
        file,
        pool,
        DEFAULT_SHEET_CANVAS,
        Math.floor(idx / perPage),
        idx % perPage,
        idx,
      ),
    );
  const pageCount = Math.max(1, Math.ceil(items.length / perPage));
  return {
    canvasSpec: { ...DEFAULT_SHEET_CANVAS, pageCount },
    items,
  };
}

export async function executeLayoutSaveOrPrint(input: {
  kind: 'saving' | 'printing';
  asNew: boolean;
  shopId: string;
  orderId: string;
  orderNumber: string;
  layoutId: string | null;
  layoutName: string;
  doc: EditorDocumentSnapshot;
  pool: EditorImageResourcePool;
  workerPool: AdjustmentWorkerPool;
}): Promise<{ saved: SavedLayoutDetailDto | null; notice: string | null; errorNotice?: boolean }> {
  if (input.kind === 'saving') {
    const saved = await saveEditorLayoutDocument(input);
    return { saved, notice: input.asNew ? `Saved new layout "${saved.name}".` : null };
  }
  const saveResultPromise = saveEditorLayoutDocument(input).then(
    (saved) => ({ saved, saveFailed: false }),
    () => ({ saved: null as SavedLayoutDetailDto | null, saveFailed: true }),
  );
  const outcome = await printComposedSheetViaNativeDialog({
    ...input.doc,
    pool: input.pool,
    workerPool: input.workerPool,
  });
  const { saved, saveFailed } = await saveResultPromise;
  if (outcome === 'invoked') {
    const msg = saveFailed
      ? 'Print dialog opened, but layout could not be saved.'
      : 'Layout saved and print dialog opened.';
    return { saved, notice: msg, errorNotice: saveFailed };
  }
  const errMsg = saveFailed
    ? 'Could not save layout or start native print.'
    : 'Saved layout, but native print could not start.';
  return { saved, notice: errMsg, errorNotice: true };
}

/** Computes passport-aligned crop/rotation/preset updates cleanly for one placement. */
export function resolvePassportAlignedPlacement(input: {
  faces: readonly NormalizedFaceDetection[];
  imageWidth: number;
  imageHeight: number;
  active: LayoutPlacement;
  canvasSpec: SheetCanvasSpec;
}): {
  advisory: string | null;
  apply: (item: LayoutPlacement) => LayoutPlacement;
} | null {
  const useDefaultPassport = input.active.transform.crop.presetId === 'freeform';
  const preset = STANDARD_PHOTO_PRESETS.find((p) => p.id === 'passport_35x45');
  const targetW = useDefaultPassport && preset?.widthMm ? preset.widthMm : input.active.widthMm;
  const targetH = useDefaultPassport && preset?.heightMm ? preset.heightMm : input.active.heightMm;
  const suggestion = computePassportFaceAlignment({
    faces: input.faces,
    imageWidth: input.imageWidth,
    imageHeight: input.imageHeight,
    targetWidthMm: targetW,
    targetHeightMm: targetH,
    presetId: useDefaultPassport ? 'passport_35x45' : input.active.transform.crop.presetId,
  });
  if (!suggestion) return null;
  return {
    advisory: suggestion.advisory,
    apply: (item) =>
      clampPlacementToSheet(
        {
          ...item,
          widthMm: useDefaultPassport ? targetW : item.widthMm,
          heightMm: useDefaultPassport ? targetH : item.heightMm,
          imageFit: 'fill',
          transform: clampImageTransform({
            ...item.transform,
            crop: suggestion.crop,
            rotationDeg: suggestion.rotationDeg,
            panX: 0,
            panY: 0,
          }),
        },
        input.canvasSpec,
      ),
  };
}
