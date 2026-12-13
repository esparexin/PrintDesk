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
import type { EditorDocumentSnapshot } from '../lib/editor/editorDocHelpers';
import * as actions from '../lib/editor/editorStateActions';
import {
  commitEditorHookStep,
  createEditorHookState,
  stepEditorHookHistory,
} from '../lib/editor/editorStateHistory';

/** Manages non-destructive sheet state, 25-step gesture-batched undo/redo, and atomic edits. */
export function usePhotoEditorState(initial: EditorDocumentSnapshot) {
  const [state, setState] = useState(() => createEditorHookState(initial));
  const [clipboard, setClipboard] = useState<LayoutPlacement[]>([]);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [beforeMode, setBeforeMode] = useState(false);
  const [cropMode, setCropMode] = useState(false);

  const { history, selectedIds, guides: snapGuides } = state;
  const doc = history.present;
  const selectedItems = useMemo(
    () => doc.items.filter((i) => selectedIds.includes(i.id)),
    [doc.items, selectedIds],
  );
  const activeItem =
    selectedItems[0] ?? doc.items.find((i) => i.pageIndex === activePageIndex) ?? null;

  const commitDoc = useCallback(
    (
      fn: (
        p: EditorDocumentSnapshot,
        ids: readonly string[],
      ) => { doc: EditorDocumentSnapshot; guides?: pe.SnapGuideLine[]; ids?: string[] },
      asGesture = false,
    ) => setState((s) => commitEditorHookStep(s, fn(s.history.present, s.selectedIds), asGesture)),
    [],
  );

  const applyForSelected = useCallback(
    (
      fn: (p: EditorDocumentSnapshot, ids: readonly string[]) => EditorDocumentSnapshot,
      asGesture = false,
    ) => commitDoc((p, ids) => ({ doc: fn(p, ids) }), asGesture),
    [commitDoc],
  );

  return {
    doc,
    activeItem,
    selectedIds,
    selectedItems,
    clipboardCount: clipboard.length,
    activePageIndex: Math.min(activePageIndex, doc.canvasSpec.pageCount - 1),
    beforeMode,
    cropMode,
    setCropMode,
    snapGuides,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    setActivePageIndex: (page: number) => {
      setCropMode(false);
      setActivePageIndex(page);
    },
    toggleBeforeMode: () => {
      setCropMode(false);
      setBeforeMode((b) => !b);
    },
    clearGuides: () => setState((s) => (s.guides.length ? { ...s, guides: [] } : s)),
    setGestureActive: useCallback(
      (active: boolean) => setState((s) => ({ ...s, gestureActive: active, gesturePushed: false })),
      [],
    ),
    replaceDoc: useCallback((next: EditorDocumentSnapshot) => {
      setState(createEditorHookState(next));
      setCropMode(false);
      setActivePageIndex(0);
    }, []),
    selectPlacement: (id: string, additive = false) =>
      setState((s) => ({
        ...s,
        selectedIds: ec.toggleSelectedPlacementIds(s.selectedIds, id, additive),
      })),
    undo: () => setState((s) => stepEditorHookHistory(s, ec.undoHistorySnapshot)),
    redo: () => setState((s) => stepEditorHookHistory(s, ec.redoHistorySnapshot)),
    addPlacementFromFactory: (factory: (p: EditorDocumentSnapshot) => LayoutPlacement) =>
      commitDoc((p) => {
        const it = factory(p);
        return { doc: { ...p, items: [...p.items, it] }, ids: [it.id] };
      }),
    updateSelected: (up: (item: LayoutPlacement) => LayoutPlacement, asGesture = false) =>
      applyForSelected((p, ids) => actions.mapSelectedItemsInDoc(p, ids, up), asGesture),
    updatePlacements: (ids: readonly string[], up: (item: LayoutPlacement) => LayoutPlacement) =>
      applyForSelected((p) => actions.mapSelectedItemsInDoc(p, ids, up)),
    updateSelectedTransform: (patch: Partial<ImageTransform>, asGesture = false) =>
      applyForSelected((p, ids) => actions.updateTransformInDoc(p, ids, patch), asGesture),
    dragActiveCrop: (id: string, h: ec.CropHandle, dx: number, dy: number, r: number) =>
      applyForSelected((p) => actions.applyCropDragToDoc(p, [id], h, dx, dy, r), true),
    applyPhotoPreset: (pId: string, w: number | null, h: number | null, r: number) =>
      applyForSelected((p, ids) => actions.applyPresetToDoc(p, ids, pId, w, h, r)),
    toggleCropAspectLock: (locked: boolean, r: number) =>
      applyForSelected((p, ids) => actions.toggleAspectLockInDoc(p, ids, locked, r)),
    updateSelectedAdjustments: (patch: Partial<ImageAdjustments>) =>
      applyForSelected((p, ids) => actions.updateAdjustmentsInDoc(p, ids, patch)),
    resizePlacement: (id: string, size: ec.SheetRectMm, asGesture = false) =>
      applyForSelected((p) => actions.resizeItemInDoc(p, id, size), asGesture),
    updateFrameAppearance: (
      id: string,
      patch: Pick<LayoutPlacement, 'imageFit' | 'resizeAspectLocked'>,
    ) =>
      applyForSelected((p) =>
        actions.mapSelectedItemsInDoc(p, [id], (item) => ({ ...item, ...patch })),
      ),
    moveItem: (id: string, xMm: number, yMm: number, asGesture = false) =>
      commitDoc((p) => actions.moveItemInDoc(p, id, xMm, yMm), asGesture),
    reorderActive: (dir: 'front' | 'back') =>
      activeItem &&
      commitDoc((p) => ({
        doc: { ...p, items: pe.reorderPlacementLayer(p.items, activeItem.id, dir) },
      })),
    duplicateSelected: () =>
      commitDoc((p, ids) =>
        actions.cloneIntoDoc(
          p,
          p.items.filter((i) => ids.includes(i.id)),
        ),
      ),
    copySelected: () => setClipboard(selectedItems),
    pasteClipboard: () => commitDoc((p) => actions.cloneIntoDoc(p, clipboard, activePageIndex)),
    deleteSelected: () => commitDoc((p, ids) => actions.deleteSelectedInDoc(p, ids)),
    autoArrange: (mode: { kind: 'count'; copiesPerTemplate: number } | { kind: 'fill_page' }) => {
      commitDoc((p, ids) => actions.autoArrangeInDoc(p, ids, mode));
      setActivePageIndex(0);
    },
    updateCanvasSpec: (patch: Partial<SheetCanvasSpec>) =>
      commitDoc((p) => ({ doc: actions.updateCanvasSpecInDoc(p, patch) })),
  };
}
