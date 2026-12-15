import type { NormalizedCropRect } from '@printdesk/contracts';
import * as ec from '@printdesk/editor-core';
import type { SnapGuideLine } from '@printdesk/print-engine';
import type { EditorDocumentSnapshot } from './editorDocHelpers';

export interface EditorHookState {
  history: ec.EditorHistoryState<EditorDocumentSnapshot>;
  selectedIds: string[];
  activePageIndex: number;
  cropModeItemId: string | null;
  cropDraft: { itemId: string; crop: NormalizedCropRect } | null;
  arrangeLimited: boolean;
  gestureActive: boolean;
  gesturePushed: boolean;
  guides: SnapGuideLine[];
}

export function createEditorHookState(initial: EditorDocumentSnapshot): EditorHookState {
  const first = initial.items.find((item) => item.pageIndex === 0);
  return {
    history: ec.createEditorHistory(initial),
    selectedIds: first ? [first.id] : [],
    activePageIndex: 0,
    cropModeItemId: null,
    cropDraft: null,
    arrangeLimited: false,
    gestureActive: false,
    gesturePushed: false,
    guides: [],
  };
}

export function commitEditorHookStep(
  state: EditorHookState,
  res: {
    doc: EditorDocumentSnapshot;
    guides?: SnapGuideLine[];
    ids?: string[];
    arrangeLimited?: boolean;
  },
  asGesture: boolean,
): EditorHookState {
  const guides = res.guides ?? state.guides;
  const selectedIds = res.ids ?? state.selectedIds;
  const arrangeLimited = res.arrangeLimited ?? false;
  if (res.doc === state.history.present) {
    return guides === state.guides &&
      selectedIds === state.selectedIds &&
      arrangeLimited === state.arrangeLimited
      ? state
      : { ...state, guides, selectedIds, arrangeLimited };
  }
  const useReplace = asGesture && state.gestureActive && state.gesturePushed;
  const history = useReplace
    ? ec.replacePresentSnapshot(state.history, res.doc)
    : ec.pushHistorySnapshot(state.history, res.doc);
  const nextSelection = selectionOnPage(
    res.doc,
    state.activePageIndex,
    selectedIds,
    selectedIds.length > 0,
  );
  const keepCrop =
    state.cropModeItemId &&
    nextSelection.selectedIds.length === 1 &&
    nextSelection.selectedIds[0] === state.cropModeItemId;
  return {
    ...state,
    guides,
    ...nextSelection,
    cropModeItemId: keepCrop ? state.cropModeItemId : null,
    cropDraft: keepCrop ? state.cropDraft : null,
    arrangeLimited,
    gesturePushed: state.gestureActive ? true : state.gesturePushed,
    history,
  };
}

export function stepEditorHookHistory(
  state: EditorHookState,
  hFn: typeof ec.undoHistorySnapshot<EditorDocumentSnapshot>,
): EditorHookState {
  const history = hFn(state.history);
  const nextSelection = selectionOnPage(
    history.present,
    state.activePageIndex,
    state.selectedIds,
    state.selectedIds.length > 0,
  );
  const keepCrop =
    state.cropModeItemId &&
    nextSelection.selectedIds.length === 1 &&
    nextSelection.selectedIds[0] === state.cropModeItemId;
  return {
    ...state,
    history,
    ...nextSelection,
    cropModeItemId: keepCrop ? state.cropModeItemId : null,
    cropDraft: null,
    guides: [],
    arrangeLimited: false,
  };
}

export function selectionOnPage(
  doc: EditorDocumentSnapshot,
  page: number,
  ids: readonly string[],
  autoSelectFirst = true,
) {
  const activePageIndex = Math.min(page, doc.canvasSpec.pageCount - 1);
  const pageItems = doc.items.filter((item) => item.pageIndex === activePageIndex);
  const valid = ids.filter((id) => pageItems.some((item) => item.id === id));
  return {
    activePageIndex,
    selectedIds: valid.length || !autoSelectFirst || !pageItems[0] ? valid : [pageItems[0].id],
  };
}

export function resolveSelectionTarget(
  state: EditorHookState,
  target: string[] | 'all' | 'none',
): EditorHookState {
  const selectedIds =
    target === 'none'
      ? []
      : target === 'all'
        ? state.history.present.items
            .filter((i) => i.pageIndex === state.activePageIndex)
            .map((i) => i.id)
        : target;
  const keepCrop =
    state.cropModeItemId && selectedIds.length === 1 && selectedIds[0] === state.cropModeItemId;
  return {
    ...state,
    selectedIds,
    cropModeItemId: keepCrop ? state.cropModeItemId : null,
    cropDraft: null,
  };
}

export function togglePlacementSelection(
  state: EditorHookState,
  id: string,
  additive: boolean,
): EditorHookState {
  return resolveSelectionTarget(
    state,
    ec.toggleSelectedPlacementIds(state.selectedIds, id, additive),
  );
}

export function selectEditorPageState(state: EditorHookState, page: number): EditorHookState {
  return {
    ...state,
    ...selectionOnPage(state.history.present, page, state.selectedIds),
    cropModeItemId: null,
    cropDraft: null,
    guides: [],
  };
}
