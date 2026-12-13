'use client';

import {
  DEFAULT_BACKGROUND_SPEC,
  BACKGROUND_MODES,
  type BackgroundReplacementSpec,
} from '@printdesk/contracts';
import type { useEditorAiTools } from '../../hooks/useEditorAiTools';
import { Button } from '../ui/Button';
import { DisclosureSection } from '../ui/DisclosureSection';
import { RangeField } from '../ui/RangeField';
import { MaskBrushControls } from './MaskBrushControls';

const EXTRA_FILL_PRESETS = [
  { label: 'Sky Blue', hex: '#dbeafe' },
  { label: 'Light Gray', hex: '#e2e8f0' },
] as const;

export interface PhotoEditorBackgroundPanelProps {
  background: BackgroundReplacementSpec | undefined;
  ai: ReturnType<typeof useEditorAiTools>;
  disabled: boolean;
}

/** Local AI background removal, primary backdrop colors, and collapsible edge/brush refinement. */
export function PhotoEditorBackgroundPanel({
  background,
  ai,
  disabled,
}: PhotoEditorBackgroundPanelProps) {
  const bg = background ?? DEFAULT_BACKGROUND_SPEC;
  const activeMode = bg.mode !== 'original';

  return (
    <div className="flex flex-col gap-3 text-xs">
      <Button
        variant="primary"
        size="sm"
        disabled={disabled || ai.aiBusy}
        onClick={() => void ai.runBackgroundRemoval()}
      >
        Remove Background
      </Button>

      <div className="grid grid-cols-3 gap-1.5">
        {BACKGROUND_MODES.map((mode) => (
          <Button
            key={mode}
            variant={bg.mode === mode ? 'primary' : 'secondary'}
            size="sm"
            aria-pressed={bg.mode === mode}
            disabled={disabled || ai.aiBusy}
            onClick={() =>
              mode === 'original'
                ? ai.updateBackground({ mode })
                : void ai.runBackgroundRemoval(mode)
            }
            className="capitalize"
          >
            {mode}
          </Button>
        ))}
      </div>

      {activeMode && (
        <div className="flex flex-col gap-3">
          {bg.mode === 'solid' && (
            <div className="flex items-center gap-2">
              <Button
                variant={bg.fillColor === '#ffffff' ? 'primary' : 'secondary'}
                size="sm"
                disabled={disabled}
                onClick={() => ai.updateBackground({ fillColor: '#ffffff' })}
              >
                White
              </Button>
              <label className="ml-auto flex items-center gap-1.5 text-[var(--color-text-secondary)]">
                <span>Color</span>
                <input
                  type="color"
                  aria-label="Backdrop color"
                  disabled={disabled}
                  value={bg.fillColor}
                  onChange={(e) => ai.updateBackground({ fillColor: e.target.value })}
                  className="h-11 w-11 cursor-pointer rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-transparent p-0.5 sm:h-9 sm:w-9"
                />
              </label>
            </div>
          )}

          <DisclosureSection
            title="Refine edges"
            variant="nested"
            defaultOpen={ai.brushMode !== 'off'}
          >
            <div className="flex flex-col gap-2.5">
              {bg.mode === 'solid' && (
                <div className="flex flex-wrap gap-1.5">
                  {EXTRA_FILL_PRESETS.map((p) => (
                    <Button
                      key={p.hex}
                      variant={bg.fillColor === p.hex ? 'primary' : 'secondary'}
                      size="sm"
                      disabled={disabled}
                      onClick={() => ai.updateBackground({ fillColor: p.hex })}
                    >
                      {p.label}
                    </Button>
                  ))}
                </div>
              )}

              <RangeField
                label="Edge cutoff"
                value={bg.threshold}
                displayValue={bg.threshold.toFixed(2)}
                min={0.15}
                max={0.85}
                step={0.05}
                disabled={disabled}
                onChange={(threshold) => ai.updateBackground({ threshold })}
              />
              <RangeField
                label="Edge feather"
                value={bg.featherPx}
                displayValue={`${bg.featherPx} px`}
                min={0}
                max={12}
                step={1}
                disabled={disabled}
                onChange={(featherPx) => ai.updateBackground({ featherPx })}
              />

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
          </DisclosureSection>
        </div>
      )}
    </div>
  );
}
