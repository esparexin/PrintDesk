'use client';

import { useEffect, useRef } from 'react';
import { canDeleteSelectedPlacements } from '../lib/editor/selectedPhotoMenu';
import type { usePhotoEditorState } from './usePhotoEditorState';

const NON_TEXT_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'radio',
  'range',
  'reset',
  'submit',
]);

function isInputGuard(target: EventTarget | null, allInputs = false): boolean {
  const el = target instanceof HTMLElement ? target : document.activeElement;
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  if (allInputs) {
    const role = el.getAttribute('role');
    return el.tagName === 'INPUT' || role === 'slider' || role === 'tab' || role === 'menuitem';
  }
  return el.tagName === 'INPUT' && !NON_TEXT_INPUT_TYPES.has((el as HTMLInputElement).type);
}

/** Registers editor undo/redo/clipboard/delete/crop shortcuts while preserving native text editing. */
export function useEditorKeyboardShortcuts({
  editor,
  locked,
  onNotice,
}: {
  editor: ReturnType<typeof usePhotoEditorState>;
  locked: boolean;
  onNotice?: ((tone: 'error' | 'info', message: string) => void) | undefined;
}) {
  const latestRef = useRef({ editor, locked, onNotice });
  useEffect(() => {
    latestRef.current = { editor, locked, onNotice };
  }, [editor, locked, onNotice]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const { editor: ed, locked: isLocked, onNotice: notify } = latestRef.current;
      if (isLocked) return;
      if (
        document.querySelector(
          'dialog[open], [role="dialog"]:not([hidden]), [role="menu"]:not([hidden])',
        )
      ) {
        return;
      }
      if (isInputGuard(event.target) || isInputGuard(document.activeElement)) return;

      if (ed.cropDraft) {
        if (event.key === 'Escape') {
          event.preventDefault();
          ed.finishCrop(false);
        } else if (
          event.key === 'Enter' &&
          !(event.target instanceof HTMLElement && ['BUTTON', 'A'].includes(event.target.tagName))
        ) {
          event.preventDefault();
          ed.finishCrop(true);
        }
        return;
      }

      const key = event.key.toLowerCase();
      const mod = (event.metaKey || event.ctrlKey) && !event.altKey;

      if (mod && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) {
          if (ed.canRedo) ed.redo();
        } else if (ed.canUndo) {
          ed.undo();
        }
        return;
      }
      if (event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && key === 'y') {
        event.preventDefault();
        if (ed.canRedo) ed.redo();
        return;
      }
      if (mod && !event.shiftKey && key === 'c') {
        if (window.getSelection()?.toString()) return;
        if (ed.selectedItems.length === 0) return;
        event.preventDefault();
        ed.copySelected();
        return;
      }
      if (mod && !event.shiftKey && key === 'v') {
        if (ed.clipboardCount === 0) return;
        event.preventDefault();
        ed.pasteClipboard();
        return;
      }
      if (mod && !event.shiftKey && key === 'd') {
        if (ed.selectedItems.length === 0) return;
        event.preventDefault();
        ed.duplicateSelected();
        return;
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && !mod) {
        if (ed.selectedItems.length === 0) return;
        event.preventDefault();
        if (canDeleteSelectedPlacements(ed.doc.items.length, ed.selectedItems.length)) {
          ed.deleteSelected();
        } else {
          notify?.('info', 'At least one photo must stay on the sheet.');
        }
        return;
      }
      if (!mod && !event.altKey && !isInputGuard(event.target, true) && ed.selectedItems.length) {
        const step = event.shiftKey ? 5 : 2;
        const deltas: Record<string, [number, number]> = {
          ArrowRight: [step, 0],
          ArrowLeft: [-step, 0],
          ArrowDown: [0, step],
          ArrowUp: [0, -step],
        };
        const delta = deltas[event.key];
        if (!delta) return;
        event.preventDefault();
        const [dx, dy] = delta;
        if (ed.selectedItems.length === 1 && ed.activeItem) {
          ed.moveItem(
            ed.activeItem.id,
            ed.activeItem.xMm + dx,
            ed.activeItem.yMm + dy,
            false,
            true,
          );
        } else {
          ed.updateSelected((item) => ({ ...item, xMm: item.xMm + dx, yMm: item.yMm + dy }));
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
