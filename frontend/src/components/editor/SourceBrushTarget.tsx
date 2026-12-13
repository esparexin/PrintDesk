'use client';

import type { MaskBrushMode, MaskBrushStroke, SheetCanvasSpec } from '@printdesk/contracts';
import type { SheetRectMm } from '@printdesk/editor-core';
import { startCanvasMaskBrushDraw } from '../../lib/editor/canvasPointerDrag';
import { getPlacementBoxStyle } from '../../lib/editor/editorStateActions';
import { Button } from '../ui/Button';

export function SourceBrushTarget({
  rect,
  canvasSpec,
  mode,
  radius,
  onStroke,
  onExitBrush,
}: {
  rect: SheetRectMm;
  canvasSpec: SheetCanvasSpec;
  mode: MaskBrushMode;
  radius?: number | undefined;
  onStroke: (stroke: MaskBrushStroke) => void;
  onExitBrush?: (() => void) | undefined;
}) {
  return (
    <Button
      variant="canvas"
      className="cursor-crosshair"
      aria-label="Brush on source photo"
      style={getPlacementBoxStyle(rect, canvasSpec)}
      onKeyDown={(ev) => {
        if (ev.key === 'Escape') {
          ev.preventDefault();
          onExitBrush?.();
        }
      }}
      onPointerDown={(ev) => {
        if (!ev.isPrimary || ev.button !== 0) return;
        startCanvasMaskBrushDraw({
          ev,
          itemEl: ev.currentTarget,
          mode,
          radiusNorm: radius ?? 0.04,
          onCommitStroke: onStroke,
        });
      }}
    />
  );
}
