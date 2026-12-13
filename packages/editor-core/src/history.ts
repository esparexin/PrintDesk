import { EDITOR_RESOURCE_LIMITS, type LayoutPlacement } from '@printdesk/contracts';

export interface EditorHistoryState<T> {
  past: T[];
  present: T;
  future: T[];
  maxDepth: number;
}

export function createEditorHistory<T>(
  initial: T,
  maxDepth = EDITOR_RESOURCE_LIMITS.maxUndoHistory,
): EditorHistoryState<T> {
  return { past: [], present: initial, future: [], maxDepth: Math.max(1, maxDepth) };
}

export function pushHistorySnapshot<T>(
  state: EditorHistoryState<T>,
  nextPresent: T,
): EditorHistoryState<T> {
  const nextPast = [...state.past, state.present].slice(-state.maxDepth);
  return { past: nextPast, present: nextPresent, future: [], maxDepth: state.maxDepth };
}

export function replacePresentSnapshot<T>(
  state: EditorHistoryState<T>,
  nextPresent: T,
): EditorHistoryState<T> {
  return { ...state, present: nextPresent, future: [] };
}

export function undoHistorySnapshot<T>(state: EditorHistoryState<T>): EditorHistoryState<T> {
  if (state.past.length === 0) return state;
  const previous = state.past[state.past.length - 1]!;
  return {
    past: state.past.slice(0, -1),
    present: previous,
    future: [state.present, ...state.future].slice(0, state.maxDepth),
    maxDepth: state.maxDepth,
  };
}

export function redoHistorySnapshot<T>(state: EditorHistoryState<T>): EditorHistoryState<T> {
  if (state.future.length === 0) return state;
  const next = state.future[0]!;
  return {
    past: [...state.past, state.present].slice(-state.maxDepth),
    present: next,
    future: state.future.slice(1),
    maxDepth: state.maxDepth,
  };
}

export function toggleSelectedPlacementIds(
  currentIds: readonly string[],
  targetId: string,
  additive: boolean,
): string[] {
  if (!additive) return [targetId];
  return currentIds.includes(targetId)
    ? currentIds.filter((id) => id !== targetId)
    : [...currentIds, targetId];
}

/**
 * Creates independent layout placement clones reusing the same authorized fileId/assetId references.
 */
export function clonePlacementsWithNewIds(
  source: readonly LayoutPlacement[],
  idGenerator: () => string,
  options: { targetPageIndex?: number; offsetMm?: number; startZIndex: number },
): LayoutPlacement[] {
  const offsetMm = options.offsetMm ?? 4;
  return source.map((item, idx) => ({
    ...item,
    id: idGenerator(),
    pageIndex: options.targetPageIndex ?? item.pageIndex,
    xMm: Number((item.xMm + offsetMm).toFixed(2)),
    yMm: Number((item.yMm + offsetMm).toFixed(2)),
    zIndex: options.startZIndex + idx,
    transform: {
      ...item.transform,
      crop: { ...item.transform.crop },
      perspective: {
        tl: { ...item.transform.perspective.tl },
        tr: { ...item.transform.perspective.tr },
        br: { ...item.transform.perspective.br },
        bl: { ...item.transform.perspective.bl },
      },
    },
    adjustments: { ...item.adjustments },
  }));
}
