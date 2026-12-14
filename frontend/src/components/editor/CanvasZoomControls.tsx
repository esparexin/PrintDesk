'use client';

import { Button } from '../ui/Button';

export interface CanvasZoomControlsProps {
  zoom: number;
  onStep: (delta: number) => void;
  onReset: () => void;
}

/** Non-destructive workspace canvas zoom controls that never alter physical print dimensions. */
export function CanvasZoomControls({ zoom, onStep, onReset }: CanvasZoomControlsProps) {
  return (
    <div className="flex items-center gap-1">
      <Button
        variant="secondary"
        size="sm"
        aria-label="Zoom out canvas"
        disabled={zoom <= 0.5}
        onClick={() => onStep(-0.25)}
      >
        −
      </Button>
      <Button
        variant="secondary"
        size="sm"
        aria-label={`${Math.round(zoom * 100)}% reset canvas zoom`}
        onClick={onReset}
        className="tabular-nums"
      >
        {Math.round(zoom * 100)}%
      </Button>
      <Button
        variant="secondary"
        size="sm"
        aria-label="Zoom in canvas"
        disabled={zoom >= 2.5}
        onClick={() => onStep(0.25)}
      >
        +
      </Button>
    </div>
  );
}
