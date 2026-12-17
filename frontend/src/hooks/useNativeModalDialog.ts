'use client';

import { useEffect, useRef, type RefObject } from 'react';

/**
 * Manages native modal `<dialog>` showModal/close lifecycle and safe opener focus restoration.
 */
export function useNativeModalDialog(
  open: boolean,
  returnFocusRef?: RefObject<HTMLElement | null>,
): RefObject<HTMLDialogElement | null> {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      wasOpenRef.current = true;
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (!dialog.open) dialog.showModal();
      return;
    }
    if (dialog.open) dialog.close();
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      (returnFocusRef?.current ?? openerRef.current)?.focus();
    }
    openerRef.current = null;
  }, [open, returnFocusRef]);

  return dialogRef;
}
