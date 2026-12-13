import * as ec from '@printdesk/editor-core';
import type { SnapGuideLine } from '@printdesk/print-engine';
import type { EditorDocumentSnapshot } from './editorDocHelpers';

export interface EditorHookState {
  history: ec.EditorHistoryState<EditorDocumentSnapshot>;
  selectedIds: string[];
  gestureActive: boolean;
  gesturePushed: boolean;
  guides: SnapGuideLine[];
}

export function createEditorHookState(initial: EditorDocumentSnapshot): EditorHookState {
  return {
    history: ec.createEditorHistory(initial),
    selectedIds: initial.items[0] ? [initial.items[0].id] : [],
    gestureActive: false,
    gesturePushed: false,
    guides: [],
  };
}

export function commitEditorHookStep(
  state: EditorHookState,
  res: { doc: EditorDocumentSnapshot; guides?: SnapGuideLine[]; ids?: string[] },
  asGesture: boolean,
): EditorHookState {
  const guides = res.guides ?? state.guides;
  const selectedIds = res.ids ?? state.selectedIds;
  if (res.doc === state.history.present) {
    return guides === state.guides && selectedIds === state.selectedIds
      ? state
      : { ...state, guides, selectedIds };
  }
  const useReplace = asGesture && state.gestureActive && state.gesturePushed;
  const history = useReplace
    ? ec.replacePresentSnapshot(state.history, res.doc)
    : ec.pushHistorySnapshot(state.history, res.doc);
  return {
    ...state,
    guides,
    selectedIds,
    gesturePushed: state.gestureActive ? true : state.gesturePushed,
    history,
  };
}

export function stepEditorHookHistory(
  state: EditorHookState,
  hFn: typeof ec.undoHistorySnapshot<EditorDocumentSnapshot>,
): EditorHookState {
  const history = hFn(state.history);
  const valid = state.selectedIds.filter((id) => history.present.items.some((i) => i.id === id));
  const fallback = history.present.items[0] ? [history.present.items[0].id] : [];
  return { ...state, history, selectedIds: valid.length ? valid : fallback, guides: [] };
}
