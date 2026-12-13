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
}: {
  rect: SheetRectMm;
  canvasSpec: SheetCanvasSpec;
  mode: MaskBrushMode;
  radius?: number | undefined;
  onStroke: (stroke: MaskBrushStroke) => void;
}) {
  return (
    <Button
      variant="canvas"
      className="cursor-crosshair"
      aria-label="Brush on source photo"
      style={getPlacementBoxStyle(rect, canvasSpec)}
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
