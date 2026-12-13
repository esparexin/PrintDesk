'use client';

import {
  DEFAULT_BACKGROUND_SPEC,
  type BackgroundMode,
  type BackgroundReplacementSpec,
} from '@printdesk/contracts';
import type { useEditorAiTools } from '../../hooks/useEditorAiTools';
import { Button } from '../ui/Button';
import { MaskBrushControls } from './MaskBrushControls';

const FILL_PRESETS = [
  { label: 'White', hex: '#ffffff' },
  { label: 'Sky Blue', hex: '#dbeafe' },
  { label: 'Light Gray', hex: '#e2e8f0' },
] as const;

export interface PhotoEditorBackgroundPanelProps {
  background: BackgroundReplacementSpec | undefined;
  ai: ReturnType<typeof useEditorAiTools>;
  disabled: boolean;
}

/** Local AI background removal, solid/transparent backdrop replacement, and manual mask brush panel. */
export function PhotoEditorBackgroundPanel({
  background,
  ai,
  disabled,
}: PhotoEditorBackgroundPanelProps) {
  const bg = background ?? DEFAULT_BACKGROUND_SPEC;
  const activeMode = bg.mode !== 'original';

  return (
    <div className="flex flex-col gap-3 text-xs">
      <div className="flex gap-2">
        <Button
          variant="primary"
          disabled={disabled || ai.aiBusy !== null}
          onClick={() => void ai.runBackgroundRemoval()}
          className="flex-1"
        >
          {ai.aiBusy === 'segment' ? 'Removing background…' : 'Remove Background'}
        </Button>
        {ai.aiBusy !== null && (
          <Button variant="secondary" onClick={ai.cancelAi}>
            Cancel
          </Button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {(['original', 'solid', 'transparent'] as BackgroundMode[]).map((mode) => (
          <Button
            key={mode}
            variant={bg.mode === mode ? 'primary' : 'secondary'}
            disabled={disabled || ai.aiBusy !== null}
            onClick={() => ai.updateBackground({ mode })}
            className="capitalize"
          >
            {mode}
          </Button>
        ))}
      </div>

      {activeMode && (
        <div className="flex flex-col gap-3">
          {bg.mode === 'solid' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {FILL_PRESETS.map((p) => (
                <Button
                  key={p.hex}
                  variant={bg.fillColor === p.hex ? 'primary' : 'secondary'}
                  disabled={disabled}
                  onClick={() => ai.updateBackground({ fillColor: p.hex })}
                >
                  {p.label}
                </Button>
              ))}
              <input
                type="color"
                aria-label="Backdrop color"
                disabled={disabled}
                value={bg.fillColor}
                onChange={(e) => ai.updateBackground({ fillColor: e.target.value })}
                className="ml-auto h-9 w-9 cursor-pointer rounded border border-[var(--color-border-subtle)] bg-transparent p-0.5"
              />
            </div>
          )}

          <label className="flex flex-col gap-1 font-medium text-[var(--color-text-secondary)]">
            Edge cutoff ({bg.threshold.toFixed(2)})
            <input
              type="range"
              min={0.15}
              max={0.85}
              step={0.05}
              disabled={disabled}
              value={bg.threshold}
              onChange={(e) => ai.updateBackground({ threshold: Number(e.target.value) })}
            />
          </label>
          <label className="flex flex-col gap-1 font-medium text-[var(--color-text-secondary)]">
            Edge feather ({bg.featherPx} px)
            <input
              type="range"
              min={0}
              max={12}
              step={1}
              disabled={disabled}
              value={bg.featherPx}
              onChange={(e) => ai.updateBackground({ featherPx: Number(e.target.value) })}
            />
          </label>

          <MaskBrushControls
            brushMode={ai.brushMode}
            brushRadiusNorm={ai.brushRadiusNorm}
            strokeCount={bg.brushStrokes.length}
            disabled={disabled}
            onModeChange={ai.setBrushMode}
            onRadiusChange={ai.setBrushRadiusNorm}
            onClearStrokes={() => ai.updateBackground({ brushStrokes: [] })}
          />
        </div>
      )}
    </div>
  );
}
