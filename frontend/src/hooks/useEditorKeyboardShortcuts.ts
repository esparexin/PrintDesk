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

function isEditableElement(target: EventTarget | null): boolean {
  const el = target instanceof HTMLElement ? target : document.activeElement;
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  if (el.tagName !== 'INPUT') return false;
  return !NON_TEXT_INPUT_TYPES.has((el as HTMLInputElement).type);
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
      if (isEditableElement(event.target) || isEditableElement(document.activeElement)) return;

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
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
