'use client';

import type { LayoutPlacement } from '@printdesk/contracts';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import { dispatchCanvasItemPointerDown } from '../../lib/editor/canvasMarquee';
import { handleArrowKey } from '../../lib/editor/canvasPointerDrag';
import { getPlacementBoxStyle } from '../../lib/editor/editorStateActions';
import { Button } from '../ui/Button';

interface PhotoPlacementTargetProps {
  item: LayoutPlacement;
  name: string;
  editor: ReturnType<typeof usePhotoEditorState>;
  surfaceRef: React.RefObject<HTMLDivElement | null>;
  disabled: boolean;
  onContextMenu?: (x: number, y: number) => void;
}

export function PhotoPlacementTarget({
  item,
  name,
  editor,
  surfaceRef,
  disabled,
  onContextMenu,
}: PhotoPlacementTargetProps) {
  const selected = editor.selectedIds.includes(item.id);
  return (
    <Button
      variant="canvas"
      disabled={disabled}
      aria-label={`${name} ${item.widthMm}×${item.heightMm}mm`}
      aria-pressed={selected}
      title={`${name} · ${item.widthMm}×${item.heightMm} mm (Page ${item.pageIndex + 1})`}
      onPointerDown={(ev) =>
        dispatchCanvasItemPointerDown(ev, surfaceRef.current, item, editor, onContextMenu)
      }
      onContextMenu={(ev) => {
        if (disabled || !onContextMenu) return;
        ev.preventDefault();
        ev.stopPropagation();
        if (!selected) editor.selectPlacement(item.id, false);
        onContextMenu(ev.clientX, ev.clientY);
      }}
      onClick={(ev) => {
        if (ev.detail === 0)
          editor.selectPlacement(item.id, ev.shiftKey || ev.metaKey || ev.ctrlKey);
      }}
      onDoubleClick={() => {
        if (disabled) return;
        if (!selected || editor.selectedItems.length !== 1) editor.selectPlacement(item.id, false);
        editor.startCrop();
      }}
      onKeyDown={(ev) => {
        if (
          !disabled &&
          onContextMenu &&
          (ev.key === 'ContextMenu' || (ev.shiftKey && ev.key === 'F10'))
        ) {
          ev.preventDefault();
          const rect = ev.currentTarget.getBoundingClientRect();
          onContextMenu(rect.left + rect.width / 2, rect.top + rect.height / 2);
          return;
        }
        handleArrowKey(ev, ev.shiftKey ? 5 : 2, (dx, dy) =>
          selected && editor.selectedItems.length > 1
            ? editor.moveSelectedBy(dx, dy)
            : editor.moveItem(item.id, item.xMm + dx, item.yMm + dy),
        );
      }}
      style={{
        ...getPlacementBoxStyle(item, editor.doc.canvasSpec),
        transform:
          item.imageFit !== 'fill' && item.transform.rotationDeg
            ? `rotate(${item.transform.rotationDeg}deg)`
            : undefined,
      }}
      className={`cursor-move ${selected ? 'ring-2 ring-[var(--color-accent)]' : 'hover:ring-1 hover:ring-[var(--color-border-strong)]'}`}
    />
  );
}
