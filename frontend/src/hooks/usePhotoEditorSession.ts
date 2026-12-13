'use client';

import { useCallback, useState } from 'react';
import type {
  OperatorOrderDetailDto,
  OperatorOrderFileDto,
  SavedLayoutDetailDto,
} from '@printdesk/contracts';
import {
  buildPlacementFromFile,
  DEFAULT_SHEET_CANVAS,
  executeLayoutSaveOrPrint,
  type EditorDocumentSnapshot,
} from '../lib/editor/editorDocHelpers';
import { toOperatorErrorMessage } from '../lib/operatorOrderState';
import { resolveAuthOrUiError } from '../lib/sessionStore';
import { useEditorAssetLoader } from './useEditorAssetLoader';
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
  const { pool, workerPool, ensureAdditionalAsset } = assets;

  const runAction = useCallback(
    async (kind: 'saving' | 'printing', asNew: boolean) => {
      if (busyAction || orderExpired || editorDoc.items.length === 0) return;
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
          doc: editorDoc,
          pool,
          workerPool,
        });
        setLayoutId(res.saved.id);
        setLayoutName(res.saved.name);
        setBaseline({ doc: editorDoc, name: res.saved.name });
        onSaved?.(res.saved);
        if (kind === 'saving' && !asNew) onClose();
        else if (res.notice) setNotice(res.errorNotice ? 'error' : 'info', res.notice);
      } catch (err) {
        const msg = resolveAuthOrUiError(err, toOperatorErrorMessage(err, 'Editor action failed.'));
        if (msg) setNotice('error', msg);
      } finally {
        setBusyAction(null);
      }
    },
    [
      pool,
      workerPool,
      busyAction,
      editorDoc,
      layoutId,
      layoutName,
      onClose,
      onSaved,
      order.id,
      order.orderNumber,
      orderExpired,
      shopId,
      setNotice,
    ],
  );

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
      baseline !== null && (baseline.doc !== editorDoc || baseline.name !== layoutName),
    setLayoutName,
    statusNotice,
    setNotice,
    editor,
    addFileToSheet,
    saveAndClose: (asNew: boolean) => runAction('saving', asNew),
    saveAndPrint: () => runAction('printing', false),
  };
}
