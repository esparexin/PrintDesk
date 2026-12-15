'use client';

import { useCallback, useState } from 'react';
import type {
  OperatorOrderDetailDto,
  OperatorOrderFileDto,
  SavedLayoutDetailDto,
} from '@printdesk/contracts';
import { applyCropDraftToDoc } from '../lib/editor/editorCropDraft';
import {
  buildPlacementFromFile,
  DEFAULT_SHEET_CANVAS,
  executeLayoutSaveOrPrint,
  type EditorDocumentSnapshot,
} from '../lib/editor/editorDocHelpers';
import { toOperatorErrorMessage } from '../lib/operatorOrderState';
import { resolveAuthOrUiError } from '../lib/sessionStore';
import { useEditorAssetLoader } from './useEditorAssetLoader';
import { useEditorKeyboardShortcuts } from './useEditorKeyboardShortcuts';
import { usePhotoEditorState } from './usePhotoEditorState';

export interface UsePhotoEditorSessionOptions {
  shopId: string;
  order: OperatorOrderDetailDto;
  initialFiles: readonly OperatorOrderFileDto[];
  initialLayout: SavedLayoutDetailDto | null;
  orderExpired: boolean;
  onSaved?: (saved: SavedLayoutDetailDto) => void;
  onClose: () => void;
}

/** Coordinates editor state, Save / Save & Print actions, unsaved tracking, and expiry restrictions. */
export function usePhotoEditorSession(opts: UsePhotoEditorSessionOptions) {
  const { shopId, order, initialFiles, initialLayout, orderExpired, onSaved, onClose } = opts;
  const initialName = initialLayout?.name ?? `${order.orderNumber} Sheet`;
  const [busyAction, setBusyAction] = useState<'saving' | 'printing' | null>(null);
  const [layoutId, setLayoutId] = useState<string | null>(initialLayout?.id ?? null);
  const [layoutName, setLayoutName] = useState(initialName);
  const [baseline, setBaseline] = useState<{ doc: EditorDocumentSnapshot; name: string } | null>(
    null,
  );
  const [statusNotice, setStatusNotice] = useState<{
    tone: 'error' | 'info';
    message: string;
  } | null>(null);

  const editor = usePhotoEditorState({ canvasSpec: DEFAULT_SHEET_CANVAS, items: [] });
  const { replaceDoc, addPlacementFromFactory, doc: editorDoc, activePageIndex } = editor;
  const setNotice = useCallback(
    (tone: 'error' | 'info', message: string) => setStatusNotice({ tone, message }),
    [],
  );
  const handleError = useCallback((m: string) => setNotice('error', m), [setNotice]);
  const clearNotice = useCallback(() => setStatusNotice(null), []);
  const handleLoadedDoc = useCallback(
    (next: EditorDocumentSnapshot) => {
      replaceDoc(next);
      setBaseline({ doc: next, name: initialName });
    },
    [replaceDoc, initialName],
  );

  const assets = useEditorAssetLoader({
    shopId,
    order,
    initialFiles,
    initialLayout,
    orderExpired,
    replaceDoc: handleLoadedDoc,
    onErrorNotice: handleError,
    onLoadedNoticeClear: clearNotice,
  });
  useEditorKeyboardShortcuts({
    editor,
    locked: orderExpired || busyAction !== null || assets.loadingAssets,
    onNotice: setNotice,
  });
  const { pool, workerPool, ensureAdditionalAsset } = assets;

  const applySaved = (s: SavedLayoutDetailDto, savedDoc: EditorDocumentSnapshot) => {
    setLayoutId(s.id);
    setLayoutName(s.name);
    setBaseline({ doc: savedDoc, name: s.name });
    onSaved?.(s);
  };

  const runAction = async (kind: 'saving' | 'printing', asNew: boolean) => {
    if (busyAction || orderExpired || editorDoc.items.length === 0) return;
    const docToSave = editor.cropDraft
      ? applyCropDraftToDoc(editorDoc, editor.cropDraft)
      : editorDoc;
    if (editor.cropDraft) editor.finishCrop(true);
    setBusyAction(kind);
    setStatusNotice(null);
    try {
      const res = await executeLayoutSaveOrPrint({
        kind,
        asNew,
        shopId,
        orderId: order.id,
        orderNumber: order.orderNumber,
        layoutId,
        layoutName,
        doc: docToSave,
        pool,
        workerPool,
      });
      if (res.saved) applySaved(res.saved, docToSave);
      if (kind === 'saving' && !asNew && res.saved) onClose();
      else if (res.notice) setNotice(res.errorNotice ? 'error' : 'info', res.notice);
    } catch (err) {
      const msg = resolveAuthOrUiError(err, toOperatorErrorMessage(err, 'Editor action failed.'));
      if (msg) setNotice('error', msg);
    } finally {
      setBusyAction(null);
    }
  };

  const addFileToSheet = useCallback(
    (file: OperatorOrderFileDto) => {
      void ensureAdditionalAsset(file).then((loaded) => {
        if (!loaded) return;
        addPlacementFromFactory((present) => {
          const len = present.items.length;
          return buildPlacementFromFile(file, pool, present.canvasSpec, activePageIndex, len, len);
        });
      });
    },
    [activePageIndex, addPlacementFromFactory, ensureAdditionalAsset, pool],
  );

  return {
    ...assets,
    busyAction,
    layoutId,
    layoutName,
    hasUnsavedChanges:
      Boolean(editor.cropDraft) ||
      (baseline !== null && (baseline.doc !== editorDoc || baseline.name !== layoutName)),
    setLayoutName,
    statusNotice,
    setNotice,
    clearNotice,
    editor,
    addFileToSheet,
    saveAndClose: (asNew: boolean) => runAction('saving', asNew),
    saveAndPrint: () => runAction('printing', false),
  };
}
