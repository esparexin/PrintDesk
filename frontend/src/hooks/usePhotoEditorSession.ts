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

/** Coordinates editor state, Save / Save & Print actions, and expiry restrictions. */
export function usePhotoEditorSession(opts: UsePhotoEditorSessionOptions) {
  const { shopId, order, initialFiles, initialLayout, orderExpired, onSaved, onClose } = opts;
  const [busyAction, setBusyAction] = useState<'saving' | 'printing' | null>(null);
  const [layoutId, setLayoutId] = useState<string | null>(initialLayout?.id ?? null);
  const [layoutName, setLayoutName] = useState(initialLayout?.name ?? `${order.orderNumber} Sheet`);
  const [statusNotice, setStatusNotice] = useState<{
    tone: 'error' | 'info';
    message: string;
  } | null>(null);

  const editor = usePhotoEditorState({ canvasSpec: DEFAULT_SHEET_CANVAS, items: [] });
  const handleError = useCallback((message: string) => {
    setStatusNotice({ tone: 'error', message });
  }, []);
  const clearNotice = useCallback(() => setStatusNotice(null), []);

  const assets = useEditorAssetLoader({
    shopId,
    order,
    initialFiles,
    initialLayout,
    orderExpired,
    replaceDoc: editor.replaceDoc,
    onErrorNotice: handleError,
    onLoadedNoticeClear: clearNotice,
  });

  const runAction = useCallback(
    async (kind: 'saving' | 'printing', asNew: boolean) => {
      if (busyAction || orderExpired || editor.doc.items.length === 0) return;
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
          doc: editor.doc,
          pool: assets.pool,
          workerPool: assets.workerPool,
        });
        setLayoutId(res.saved.id);
        setLayoutName(res.saved.name);
        onSaved?.(res.saved);
        if (kind === 'saving' && !asNew) onClose();
        else if (res.notice) {
          setStatusNotice({ tone: res.errorNotice ? 'error' : 'info', message: res.notice });
        }
      } catch (err) {
        const msg = resolveAuthOrUiError(err, toOperatorErrorMessage(err, 'Editor action failed.'));
        if (msg) setStatusNotice({ tone: 'error', message: msg });
      } finally {
        setBusyAction(null);
      }
    },
    [
      assets.pool,
      assets.workerPool,
      busyAction,
      editor.doc,
      layoutId,
      layoutName,
      onClose,
      onSaved,
      order.id,
      order.orderNumber,
      orderExpired,
      shopId,
    ],
  );

  const addFileToSheet = useCallback(
    (file: OperatorOrderFileDto) => {
      void assets.ensureAdditionalAsset(file).then((loaded) => {
        if (!loaded) return;
        const len = editor.doc.items.length;
        editor.addPlacement(
          buildPlacementFromFile(
            file,
            assets.pool,
            editor.doc.canvasSpec,
            editor.activePageIndex,
            len,
            len,
          ),
        );
      });
    },
    [assets, editor],
  );

  return {
    ...assets,
    busyAction,
    layoutId,
    layoutName,
    setLayoutName,
    statusNotice,
    setNotice: (tone: 'error' | 'info', message: string) => setStatusNotice({ tone, message }),
    editor,
    addFileToSheet,
    saveAndClose: (asNew: boolean) => runAction('saving', asNew),
    saveAndPrint: () => runAction('printing', false),
  };
}
