'use client';

import { useCallback, useMemo, useState } from 'react';
import type {
  ImageAdjustments,
  ImageTransform,
  LayoutPlacement,
  SheetCanvasSpec,
} from '@printdesk/contracts';
import * as ec from '@printdesk/editor-core';
import * as pe from '@printdesk/print-engine';
import { createPlacementId, type EditorDocumentSnapshot } from '../lib/editor/editorDocHelpers';

/** Manages non-destructive sheet state, 25-step undo/redo history, multi-selection, and batch edits. */
export function usePhotoEditorState(initial: EditorDocumentSnapshot) {
  const [history, setHistory] = useState(() => ec.createEditorHistory(initial));
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    initial.items[0] ? [initial.items[0].id] : [],
  );
  const [clipboard, setClipboard] = useState<LayoutPlacement[]>([]);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [beforeMode, setBeforeMode] = useState(false);
  const [snapGuides, setSnapGuides] = useState<pe.SnapGuideLine[]>([]);

  const doc = history.present;
  const selectedItems = useMemo(
    () => doc.items.filter((i) => selectedIds.includes(i.id)),
    [doc.items, selectedIds],
  );
  const activeItem =
    selectedItems[0] ?? doc.items.find((i) => i.pageIndex === activePageIndex) ?? null;

  const commit = useCallback(
    (next: EditorDocumentSnapshot) => setHistory((h) => ec.pushHistorySnapshot(h, next)),
    [],
  );
  const replaceDoc = useCallback((next: EditorDocumentSnapshot) => {
    setHistory(ec.createEditorHistory(next));
    setSelectedIds(next.items[0] ? [next.items[0].id] : []);
    setActivePageIndex(0);
  }, []);

  const updateSelected = useCallback(
    (updater: (item: LayoutPlacement) => LayoutPlacement) => {
      if (selectedIds.length === 0) return;
      const set = new Set(selectedIds);
      commit({ ...doc, items: doc.items.map((item) => (set.has(item.id) ? updater(item) : item)) });
    },
    [commit, doc, selectedIds],
  );

  const appendClones = (src: readonly LayoutPlacement[], targetPage?: number) => {
    if (src.length === 0) return;
    const clones = ec
      .clonePlacementsWithNewIds(src, createPlacementId, {
        ...(targetPage !== undefined ? { targetPageIndex: targetPage } : {}),
        startZIndex: doc.items.length,
      })
      .map((c) => pe.clampPlacementToSheet(c, doc.canvasSpec));
    commit({ ...doc, items: [...doc.items, ...clones] });
    setSelectedIds(clones.map((c) => c.id));
  };

  return {
    doc,
    activeItem,
    selectedIds,
    selectedItems,
    clipboardCount: clipboard.length,
    activePageIndex: Math.min(activePageIndex, doc.canvasSpec.pageCount - 1),
    beforeMode,
    snapGuides,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    setActivePageIndex,
    toggleBeforeMode: () => setBeforeMode((b) => !b),
    clearGuides: () => setSnapGuides([]),
    replaceDoc,
    selectPlacement: (id: string, additive = false) =>
      setSelectedIds((prev) => ec.toggleSelectedPlacementIds(prev, id, additive)),
    undo: () => setHistory((h) => ec.undoHistorySnapshot(h)),
    redo: () => setHistory((h) => ec.redoHistorySnapshot(h)),
    addPlacement: (placement: LayoutPlacement) => {
      commit({ ...doc, items: [...doc.items, placement] });
      setSelectedIds([placement.id]);
    },
    updateSelected,
    updateSelectedTransform: (patch: Partial<ImageTransform>) =>
      updateSelected((i) => ({
        ...i,
        transform: ec.clampImageTransform({ ...i.transform, ...patch }),
      })),
    dragActiveCrop: (handle: ec.CropHandle, dx: number, dy: number, imgRatio: number) =>
      updateSelected((i) => ({
        ...i,
        transform: {
          ...i.transform,
          crop: ec.applyNinePointCropDrag(i.transform.crop, handle, dx, dy, imgRatio),
        },
      })),
    updateSelectedAdjustments: (patch: Partial<ImageAdjustments>) =>
      updateSelected((i) => ({
        ...i,
        adjustments: ec.mergeBatchAdjustments(i.adjustments, patch),
      })),
    resizeActivePhysical: (widthMm: number, heightMm: number) =>
      updateSelected((i) => pe.clampPlacementToSheet({ ...i, widthMm, heightMm }, doc.canvasSpec)),
    moveItem: (id: string, xMm: number, yMm: number) => {
      const target = doc.items.find((i) => i.id === id);
      if (!target) return;
      const samePage = doc.items.filter((i) => i.pageIndex === target.pageIndex);
      const snapped = pe.snapPlacementToGuides({ ...target, xMm, yMm }, samePage, doc.canvasSpec);
      setSnapGuides(snapped.guides);
      commit({ ...doc, items: doc.items.map((i) => (i.id === id ? snapped.placement : i)) });
    },
    reorderActive: (dir: 'front' | 'back') =>
      activeItem &&
      commit({ ...doc, items: pe.reorderPlacementLayer(doc.items, activeItem.id, dir) }),
    duplicateSelected: () => appendClones(selectedItems),
    copySelected: () => setClipboard(selectedItems),
    pasteClipboard: () => appendClones(clipboard, activePageIndex),
    deleteSelected: () => {
      const set = new Set(selectedIds);
      const remaining = doc.items.filter((i) => !set.has(i.id));
      if (remaining.length === 0 || remaining.length === doc.items.length) return;
      commit({ ...doc, items: remaining });
      setSelectedIds([remaining[0]!.id]);
    },
    autoArrange: (mode: { kind: 'count'; copiesPerTemplate: number } | { kind: 'fill_page' }) => {
      const next = pe.autoArrangeItemsOnSheet(
        selectedItems.length > 0 ? selectedItems : doc.items,
        doc.canvasSpec,
        mode,
        createPlacementId,
      );
      commit({ canvasSpec: { ...doc.canvasSpec, pageCount: next.pageCount }, items: next.items });
      setSelectedIds(next.items[0] ? [next.items[0].id] : []);
      setActivePageIndex(0);
    },
    updateCanvasSpec: (patch: Partial<SheetCanvasSpec>) => {
      const nextSpec = { ...doc.canvasSpec, ...patch };
      commit({
        canvasSpec: nextSpec,
        items: doc.items.map((i) => pe.clampPlacementToSheet(i, nextSpec)),
      });
    },
  };
}
