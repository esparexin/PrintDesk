'use client';

import { useEffect, useRef, useState } from 'react';
import { isDirectBrowserPreviewSupported, type OperatorOrderFileDto } from '@printdesk/contracts';
import { fetchShopOrderFileBlob } from '../lib/api/operatorOrders';
import { isRequestAbortedError } from '../lib/apiClient';
import { toOperatorErrorMessage } from '../lib/operatorOrderState';
import { resolveAuthOrUiError } from '../lib/sessionStore';

/** Fetches an authorized order file into a short-lived memory object URL and manages modal dialog focus. */
export function useProtectedFilePreview(
  shopId: string,
  orderId: string,
  file: OperatorOrderFileDto | null,
  expired: boolean,
) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const activeKey = file && !expired ? `${shopId}:${orderId}:${file.id}` : '';
  const canPreview = Boolean(file && !expired && isDirectBrowserPreviewSupported(file.mimeType));
  const [loaded, setLoaded] = useState<{ key: string; url: string | null; err: string | null }>({
    key: '',
    url: null,
    err: null,
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!file) {
      if (dialog.open) dialog.close();
      openerRef.current?.focus();
      openerRef.current = null;
      return;
    }
    openerRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) dialog.showModal();
  }, [file]);

  useEffect(() => {
    if (!file || !canPreview) return;
    const ctrl = new AbortController();
    let createdUrl: string | null = null;
    void fetchShopOrderFileBlob(shopId, orderId, file.id, { signal: ctrl.signal })
      .then(({ blob }) => {
        if (ctrl.signal.aborted) return;
        createdUrl = URL.createObjectURL(blob);
        setLoaded({ key: activeKey, url: createdUrl, err: null });
      })
      .catch((err) => {
        if (ctrl.signal.aborted || isRequestAbortedError(err)) return;
        const msg = resolveAuthOrUiError(
          err,
          toOperatorErrorMessage(err, 'Unable to load preview.'),
        );
        setLoaded({ key: activeKey, url: null, err: msg ?? 'Unable to load preview.' });
      });
    return () => {
      ctrl.abort();
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [activeKey, canPreview, file, orderId, shopId]);

  const matched = loaded.key === activeKey;
  return {
    dialogRef,
    canPreview,
    objectUrl: matched ? loaded.url : null,
    errorMsg: matched ? loaded.err : null,
  };
}
