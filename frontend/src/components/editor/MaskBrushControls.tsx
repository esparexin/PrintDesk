'use client';

import type { MaskBrushMode } from '@printdesk/contracts';
import { Button } from '../ui/Button';

export interface MaskBrushControlsProps {
  brushMode: 'off' | MaskBrushMode;
  brushRadiusNorm: number;
  strokeCount: number;
  disabled: boolean;
  onModeChange: (mode: 'off' | MaskBrushMode) => void;
  onRadiusChange: (radiusNorm: number) => void;
  onClearStrokes: () => void;
}

/** Manual foreground keep/erase mask brush controls for refining segmentation cutouts. */
export function MaskBrushControls({
  brushMode,
  brushRadiusNorm,
  strokeCount,
  disabled,
  onModeChange,
  onRadiusChange,
  onClearStrokes,
}: MaskBrushControlsProps) {
  return (
    <div className="flex flex-col gap-2 border-t border-[var(--color-border-subtle)] pt-2">
      <span className="font-medium text-[var(--color-text-primary)]">Manual mask brush</span>
      <div className="grid grid-cols-3 gap-1.5">
        {(['off', 'keep', 'erase'] as const).map((m) => (
          <Button
            key={m}
            variant={brushMode === m ? 'primary' : 'secondary'}
            disabled={disabled}
            onClick={() => onModeChange(m)}
            className="capitalize"
          >
            {m === 'off' ? 'Move' : m}
          </Button>
        ))}
      </div>
      {brushMode !== 'off' && (
        <label className="flex flex-col gap-1 font-medium text-[var(--color-text-secondary)]">
          Brush size ({Math.round(brushRadiusNorm * 100)}%)
          <input
            type="range"
            min={0.01}
            max={0.12}
            step={0.01}
            disabled={disabled}
            value={brushRadiusNorm}
            onChange={(e) => onRadiusChange(Number(e.target.value))}
          />
        </label>
      )}
      {strokeCount > 0 && (
        <Button variant="secondary" disabled={disabled} onClick={onClearStrokes}>
          Clear brush strokes ({strokeCount})
        </Button>
      )}
    </div>
  );
}
