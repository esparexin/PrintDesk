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

/** Fallback header rendered only when PhotoEditorCanvasStage is mounted standalone without a toolbar. */
export function StageFallbackHeader(props: {
  title: string;
  subtitle: string | null;
  showZoom: boolean;
  zoom: number;
  onStepZoom: (delta: number) => void;
  onResetZoom: () => void;
}) {
  return (
    <div className="flex w-full shrink-0 flex-wrap items-center justify-between gap-2 px-1.5 py-1 text-xs text-[var(--color-text-secondary)]">
      <span className="font-medium tabular-nums text-[var(--color-text-primary)]">
        {props.title}
      </span>
      <div className="flex items-center gap-1">
        {props.subtitle && <span className="mr-1 truncate tabular-nums">{props.subtitle}</span>}
        {props.showZoom && (
          <CanvasZoomControls
            zoom={props.zoom}
            onStep={props.onStepZoom}
            onReset={props.onResetZoom}
          />
        )}
      </div>
    </div>
  );
}
