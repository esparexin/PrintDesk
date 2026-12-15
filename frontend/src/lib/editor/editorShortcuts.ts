import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import { executeCutSelection } from './selectedPhotoMenu';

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

export function isEditorTextInputTarget(target: EventTarget | null, allInputs = false): boolean {
  const el = target instanceof HTMLElement ? target : document.activeElement;
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  if (allInputs) {
    const role = el.getAttribute('role');
    return el.tagName === 'INPUT' || role === 'slider' || role === 'tab' || role === 'menuitem';
  }
  return el.tagName === 'INPUT' && !NON_TEXT_INPUT_TYPES.has((el as HTMLInputElement).type);
}

/** Dispatches canvas keyboard shortcuts while guarding native inputs, dialogs, and OS text selections. */
export function handleEditorKeyDown(
  event: KeyboardEvent,
  ed: ReturnType<typeof usePhotoEditorState>,
  locked: boolean,
  notify?: (tone: 'error' | 'info', message: string) => void,
): void {
  if (locked || event.defaultPrevented) return;
  if (
    document.querySelector(
      'dialog[open], [role="dialog"]:not([hidden]), [role="menu"]:not([hidden])',
    )
  ) {
    return;
  }
  if (isEditorTextInputTarget(event.target) || isEditorTextInputTarget(document.activeElement)) {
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

  if (event.key === 'Escape' && !mod && !event.shiftKey && !event.altKey) {
    if (ed.selectedItems.length > 0) {
      event.preventDefault();
      ed.selectPlacements('none');
    }
    return;
  }
  if (mod && !event.shiftKey && key === 'a') {
    event.preventDefault();
    ed.selectPlacements('all');
    return;
  }
  if (mod && !event.shiftKey && key === 'c') {
    if (window.getSelection()?.toString() || ed.selectedItems.length === 0) return;
    event.preventDefault();
    ed.copySelected();
    return;
  }
  if (mod && !event.shiftKey && key === 'x') {
    if (window.getSelection()?.toString() || ed.selectedItems.length === 0) return;
    event.preventDefault();
    executeCutSelection(ed, notify);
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
    executeCutSelection(ed, notify, false);
    return;
  }
  if (
    !mod &&
    !event.altKey &&
    !isEditorTextInputTarget(event.target, true) &&
    ed.selectedItems.length
  ) {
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
    ed.moveSelectedBy(delta[0], delta[1], true);
  }
}
