'use client';

import { useEffect, useRef } from 'react';
import { handleEditorKeyDown } from '../lib/editor/editorShortcuts';
import type { usePhotoEditorState } from './usePhotoEditorState';

/** Registers editor undo/redo/clipboard/selection/delete/crop shortcuts while preserving native text editing. */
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
      handleEditorKeyDown(event, ed, isLocked, notify);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
