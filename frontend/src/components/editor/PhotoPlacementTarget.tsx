'use client';

import type { LayoutPlacement } from '@printdesk/contracts';
import type { usePhotoEditorState } from '../../hooks/usePhotoEditorState';
import { dispatchCanvasItemPointerDown, handleArrowKey } from '../../lib/editor/canvasPointerDrag';
import { getPlacementBoxStyle } from '../../lib/editor/editorStateActions';
import { Button } from '../ui/Button';

interface PhotoPlacementTargetProps {
  item: LayoutPlacement;
  name: string;
  editor: ReturnType<typeof usePhotoEditorState>;
  brush: Parameters<typeof dispatchCanvasItemPointerDown>[4];
  surfaceRef: React.RefObject<HTMLDivElement | null>;
  disabled: boolean;
}

export function PhotoPlacementTarget({
  item,
  name,
  editor,
  brush,
  surfaceRef,
  disabled,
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
        dispatchCanvasItemPointerDown(ev, surfaceRef.current, item, selected, brush, editor)
      }
      onClick={(ev) => {
        if (ev.detail === 0) editor.selectPlacement(item.id, ev.shiftKey);
      }}
      onKeyDown={(ev) =>
        handleArrowKey(ev, ev.shiftKey ? 5 : 2, (dx, dy) =>
          editor.moveItem(item.id, item.xMm + dx, item.yMm + dy),
        )
      }
      style={getPlacementBoxStyle(item, editor.doc.canvasSpec)}
      className={`${selected && brush.mode !== 'off' ? 'cursor-crosshair' : 'cursor-move'} ${selected ? 'ring-2 ring-[var(--color-accent)]' : 'hover:ring-1 hover:ring-[var(--color-border-strong)]'}`}
    />
  );
}
