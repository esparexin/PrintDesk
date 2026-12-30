'use client';

import { useCallback, useEffect, useState } from 'react';
import type {
  OperatorOrderDetailDto,
  OperatorOrderFileDto,
  SavedLayoutDetailDto,
} from '@printdesk/contracts';
import { isRequestAbortedError } from '../lib/apiClient';
import { AdjustmentWorkerPool } from '../lib/editor/adjustmentWorkerClient';
import {
  preloadInitialEditorAssets,
  type EditorDocumentSnapshot,
} from '../lib/editor/editorDocHelpers';
import { EditorImageResourcePool } from '../lib/editor/imageResourcePool';
import { toOperatorErrorMessage } from '../lib/operatorOrderState';
import { selectEditableOrderImages } from '../lib/orderFormatting';
import { resolveAuthOrUiError } from '../lib/sessionStore';

/** Manages bounded image pool, lazy rail thumbnails, Web Worker lifecycle, and disposal. */
export function useEditorAssetLoader(input: {
  shopId: string;
  order: OperatorOrderDetailDto;
  initialFiles: readonly OperatorOrderFileDto[];
  initialLayout: SavedLayoutDetailDto | null;
  orderExpired: boolean;
  replaceDoc: (snap: EditorDocumentSnapshot) => void;
  onErrorNotice: (message: string) => void;
  onLoadedNoticeClear: () => void;
}) {
  const {
    shopId,
    order,
    initialFiles,
    initialLayout,
    orderExpired,
    replaceDoc,
    onErrorNotice,
    onLoadedNoticeClear,
  } = input;
  const [pool] = useState(() => new EditorImageResourcePool());
  const [workerPool] = useState(() => new AdjustmentWorkerPool());
  const [mountSeed] = useState(() => ({
    initialFiles,
    initialLayout,
    orderFiles: order.files,
  }));
  const [loadingAssets, setLoadingAssets] = useState(() => !orderExpired);
  const [assetVersion, setAssetVersion] = useState(0);

  useEffect(() => {
    if (orderExpired) {
      pool.disposeAll();
      workerPool.terminateAll();
      return;
    }
    const ctrl = new AbortController();
    void preloadInitialEditorAssets({
      shopId,
      orderId: order.id,
      orderFiles: mountSeed.orderFiles,
      initialFiles: mountSeed.initialFiles,
      initialLayout: mountSeed.initialLayout,
      pool,
      signal: ctrl.signal,
    })
      .then((snap) => {
        if (ctrl.signal.aborted) return;
        replaceDoc(snap);
        onLoadedNoticeClear();
        setAssetVersion((v) => v + 1);
        const pendingThumbs = selectEditableOrderImages(mountSeed.orderFiles).filter(
          (f) => !pool.getThumbnailUrl(f.assetId),
        );
        for (let i = 0; i < Math.min(2, pendingThumbs.length); i += 1) {
          const worker = async () => {
            while (!ctrl.signal.aborted) {
              const nextFile = pendingThumbs.shift();
              if (!nextFile) break;
              const url = await pool.ensureThumbnail(shopId, order.id, nextFile, ctrl.signal);
              if (url && !ctrl.signal.aborted) setAssetVersion((v) => v + 1);
            }
          };
          void worker();
        }
      })
      .catch((err) => {
        if (ctrl.signal.aborted || isRequestAbortedError(err)) return;
        const msg = resolveAuthOrUiError(
          err,
          toOperatorErrorMessage(err, 'Unable to load photos.'),
        );
        if (msg) onErrorNotice(msg);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoadingAssets(false);
      });
    return () => ctrl.abort();
  }, [
    mountSeed,
    onErrorNotice,
    onLoadedNoticeClear,
    order.id,
    orderExpired,
    pool,
    replaceDoc,
    shopId,
    workerPool,
  ]);

  useEffect(() => {
    return () => {
      pool.disposeAll();
      workerPool.terminateAll();
    };
  }, [pool, workerPool]);

  const ensureAdditionalAsset = useCallback(
    (file: OperatorOrderFileDto) =>
      orderExpired ? Promise.resolve(null) : pool.ensureAsset(shopId, order.id, file),
    [order.id, orderExpired, pool, shopId],
  );

  return {
    pool,
    workerPool,
    assetVersion,
    loadingAssets: orderExpired ? false : loadingAssets,
    ensureAdditionalAsset,
  };
}
