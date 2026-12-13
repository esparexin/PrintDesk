'use client';

import { useState } from 'react';
import type { OperatorOrderFileDto } from '@printdesk/contracts';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import {
  buildSelectedPhotoMenuItems,
  canDeleteSelectedPlacements,
} from '../../lib/editor/selectedPhotoMenu';
import { ActionMenu } from '../ui/ActionMenu';

/** Compact selected-photo status bar with accessible Photo actions dropdown menu. */
export function PhotoSelectionBar({
  editor,
  orderFiles,
  locked,
}: {
  editor: ReturnType<typeof usePhotoEditorState>;
  orderFiles: readonly OperatorOrderFileDto[];
  locked: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { activeItem, selectedItems, activePageIndex, doc } = editor;
  const pageItemCount = doc.items.filter((i) => i.pageIndex === activePageIndex).length;
  const activeName = activeItem
    ? orderFiles.find((f) => f.id === activeItem.fileId)?.originalFilename
    : undefined;
  const contextText = activeItem
    ? selectedItems.length > 1
      ? `${selectedItems.length} photos selected`
      : `${activeName ? `${activeName} · ` : ''}${activeItem.widthMm}×${activeItem.heightMm} mm`
    : 'No photo selected';
  const lastPhotoBlocked =
    selectedItems.length > 0 &&
    !canDeleteSelectedPlacements(doc.items.length, selectedItems.length);

  return (
    <div className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs">
      <div className="min-w-0">
        <p className="truncate font-medium tabular-nums text-[var(--color-text-primary)]">
          {contextText}
        </p>
        {lastPhotoBlocked && (
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            Keep at least one photo on the sheet.
          </p>
        )}
      </div>
      <ActionMenu
        label="Selected photo actions"
        triggerLabel="Photo actions"
        open={menuOpen}
        onOpenChange={setMenuOpen}
        disabled={locked}
        items={buildSelectedPhotoMenuItems({ editor, locked, pageItemCount })}
      />
    </div>
  );
}
