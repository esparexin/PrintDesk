import type { ActionMenuItem } from '../../components/ui/ActionMenu';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';

export function canDeleteSelectedPlacements(totalItems: number, selectedCount: number): boolean {
  return selectedCount > 0 && totalItems > selectedCount;
}

export function executeCutSelection(
  editor: Pick<
    ReturnType<typeof usePhotoEditorState>,
    'doc' | 'selectedItems' | 'copySelected' | 'deleteSelected'
  >,
  notify?: (tone: 'error' | 'info', message: string) => void,
  copy = true,
): void {
  if (copy) editor.copySelected();
  if (canDeleteSelectedPlacements(editor.doc.items.length, editor.selectedItems.length)) {
    editor.deleteSelected();
  } else {
    notify?.('info', 'At least one photo must stay on the sheet.');
  }
}

function buildUndoRedoMenuItems(
  editor: ReturnType<typeof usePhotoEditorState>,
  locked: boolean,
): ActionMenuItem[] {
  return [
    {
      id: 'undo',
      label: 'Undo',
      shortcut: 'Ctrl/Cmd+Z',
      disabled: locked || !editor.canUndo,
      onSelect: editor.undo,
    },
    {
      id: 'redo',
      label: 'Redo',
      shortcut: 'Ctrl/Cmd+Shift+Z',
      disabled: locked || !editor.canRedo,
      onSelect: editor.redo,
    },
  ];
}

export function buildSelectedPhotoMenuItems({
  editor,
  locked,
  pageItemCount,
}: {
  editor: ReturnType<typeof usePhotoEditorState>;
  locked: boolean;
  pageItemCount: number;
}): ActionMenuItem[] {
  const selectedCount = editor.selectedItems.length;
  const hasSelection = selectedCount > 0 && editor.activeItem !== null;
  const canDelete = canDeleteSelectedPlacements(editor.doc.items.length, selectedCount);

  if (editor.cropDraft) {
    return [
      {
        id: 'reset-crop',
        label: 'Reset crop',
        disabled: locked,
        onSelect: editor.resetCropDraft,
      },
      ...buildUndoRedoMenuItems(editor, locked),
    ];
  }

  const items: ActionMenuItem[] = [];

  if (hasSelection) {
    if (selectedCount === 1) {
      items.push({
        id: 'crop',
        label: 'Crop photo',
        disabled: locked,
        onSelect: editor.startCrop,
      });
    }
    items.push(
      {
        id: 'rotate-cw',
        label: 'Rotate 90° clockwise',
        disabled: locked,
        onSelect: () => editor.rotateSelected90('cw'),
      },
      {
        id: 'rotate-ccw',
        label: 'Rotate 90° anticlockwise',
        disabled: locked,
        onSelect: () => editor.rotateSelected90('ccw'),
      },
      {
        id: 'duplicate',
        label: 'Duplicate',
        shortcut: 'Ctrl/Cmd+D',
        disabled: locked,
        onSelect: editor.duplicateSelected,
      },
      {
        id: 'copy',
        label: 'Copy',
        shortcut: 'Ctrl/Cmd+C',
        disabled: locked,
        onSelect: editor.copySelected,
      },
      {
        id: 'cut',
        label: 'Cut',
        shortcut: 'Ctrl/Cmd+X',
        disabled: locked || !canDelete,
        onSelect: () => executeCutSelection(editor),
      },
    );
  }

  if (editor.clipboardCount > 0 || hasSelection) {
    items.push({
      id: 'paste',
      label: `Paste (${editor.clipboardCount})`,
      shortcut: 'Ctrl/Cmd+V',
      disabled: locked || editor.clipboardCount === 0,
      onSelect: editor.pasteClipboard,
    });
  }

  if (pageItemCount > 0 && selectedCount < pageItemCount) {
    items.push({
      id: 'select-all',
      label: 'Select all',
      shortcut: 'Ctrl/Cmd+A',
      disabled: locked,
      onSelect: () => editor.selectPlacements('all'),
    });
  }

  if (hasSelection && selectedCount === 1 && pageItemCount > 1) {
    items.push(
      {
        id: 'front',
        label: 'Bring to front',
        disabled: locked,
        onSelect: () => editor.reorderActive('front'),
      },
      {
        id: 'back',
        label: 'Send to back',
        disabled: locked,
        onSelect: () => editor.reorderActive('back'),
      },
    );
  }

  items.push(...buildUndoRedoMenuItems(editor, locked));

  if (hasSelection) {
    items.push({
      id: 'remove',
      label: 'Remove',
      shortcut: 'Del',
      tone: 'danger',
      disabled: locked || !canDelete,
      onSelect: editor.deleteSelected,
    });
  }

  return items;
}

export function buildSheetAlignMenuItems(
  editor: ReturnType<typeof usePhotoEditorState>,
  singleSelection: boolean,
  pageItemCount: number,
): ActionMenuItem[] {
  return [
    { id: 'align-left', label: 'Align left', onSelect: () => editor.alignSelected('left') },
    {
      id: 'align-cx',
      label: 'Center horizontally',
      onSelect: () => editor.alignSelected('center-x'),
    },
    { id: 'align-right', label: 'Align right', onSelect: () => editor.alignSelected('right') },
    { id: 'align-top', label: 'Align top', onSelect: () => editor.alignSelected('top') },
    {
      id: 'align-cy',
      label: 'Center vertically',
      onSelect: () => editor.alignSelected('center-y'),
    },
    { id: 'align-bottom', label: 'Align bottom', onSelect: () => editor.alignSelected('bottom') },
    {
      id: 'align-center',
      label: 'Center on paper',
      onSelect: () => editor.alignSelected('center'),
    },
    ...(singleSelection && pageItemCount > 1
      ? [
          { id: 'front', label: 'Bring to front', onSelect: () => editor.reorderActive('front') },
          { id: 'back', label: 'Send to back', onSelect: () => editor.reorderActive('back') },
        ]
      : []),
  ];
}
