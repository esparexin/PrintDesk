import type { ActionMenuItem } from '../../components/ui/ActionMenu';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';

export function canDeleteSelectedPlacements(totalItems: number, selectedCount: number): boolean {
  return selectedCount > 0 && totalItems > selectedCount;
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
        id: 'apply-crop',
        label: 'Apply crop',
        shortcut: 'Enter',
        disabled: locked,
        onSelect: () => editor.finishCrop(true),
      },
      {
        id: 'cancel-crop',
        label: 'Cancel crop',
        shortcut: 'Esc',
        disabled: locked,
        onSelect: () => editor.finishCrop(false),
      },
    ];
  }

  const items: ActionMenuItem[] = [
    {
      id: 'crop',
      label: 'Crop photo',
      disabled: locked || !hasSelection,
      onSelect: editor.startCrop,
    },
    {
      id: 'rotate-cw',
      label: 'Rotate 90° clockwise',
      disabled: locked || !hasSelection,
      onSelect: () => editor.rotateSelected90('cw'),
    },
    {
      id: 'rotate-ccw',
      label: 'Rotate 90° anticlockwise',
      disabled: locked || !hasSelection,
      onSelect: () => editor.rotateSelected90('ccw'),
    },
    {
      id: 'duplicate',
      label: 'Duplicate',
      shortcut: 'Ctrl/Cmd+D',
      disabled: locked || !hasSelection,
      onSelect: editor.duplicateSelected,
    },
    {
      id: 'copy',
      label: 'Copy',
      shortcut: 'Ctrl/Cmd+C',
      disabled: locked || !hasSelection,
      onSelect: editor.copySelected,
    },
    {
      id: 'paste',
      label: `Paste (${editor.clipboardCount})`,
      shortcut: 'Ctrl/Cmd+V',
      disabled: locked || editor.clipboardCount === 0,
      onSelect: editor.pasteClipboard,
    },
  ];

  if (pageItemCount > 1) {
    items.push(
      {
        id: 'front',
        label: 'Bring to front',
        disabled: locked || !hasSelection,
        onSelect: () => editor.reorderActive('front'),
      },
      {
        id: 'back',
        label: 'Send to back',
        disabled: locked || !hasSelection,
        onSelect: () => editor.reorderActive('back'),
      },
    );
  }

  items.push(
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
    {
      id: 'remove',
      label: 'Remove',
      shortcut: 'Del',
      tone: 'danger',
      disabled: locked || !canDelete,
      onSelect: editor.deleteSelected,
    },
  );

  return items;
}
