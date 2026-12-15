'use client';

import {
  applySheetOrientation,
  resolveSheetOrientation,
  resolveSheetPresetDimensions,
  SHEET_ORIENTATIONS,
  STANDARD_SHEET_PRESETS,
  type SheetCanvasSpec,
} from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { CheckboxField } from '../ui/CheckboxField';
import { SelectField } from '../ui/SelectField';

export interface PhotoEditorSheetPanelProps {
  canvasSpec: SheetCanvasSpec;
  disabled: boolean;
  onUpdateCanvas: (patch: Partial<SheetCanvasSpec>) => void;
}

/** Minimal physical paper size selector, orientation toggle, and opt-in cutting guides toggle. */
export function PhotoEditorSheetPanel({
  canvasSpec,
  disabled,
  onUpdateCanvas,
}: PhotoEditorSheetPanelProps) {
  const orientation = resolveSheetOrientation(canvasSpec);

  return (
    <div className="flex flex-col gap-3 text-xs">
      <SelectField
        id="editor-sheet-preset"
        label="Paper Sizes"
        value={canvasSpec.presetId}
        disabled={disabled}
        onChange={(e) => {
          const dims = resolveSheetPresetDimensions(e.target.value, orientation);
          if (dims) onUpdateCanvas({ presetId: e.target.value, ...dims });
        }}
        options={STANDARD_SHEET_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
      />

      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-[var(--color-text-secondary)]">Orientation</span>
        <div role="group" aria-label="Paper orientation" className="grid grid-cols-2 gap-1.5">
          {SHEET_ORIENTATIONS.map((mode) => (
            <Button
              key={mode}
              variant={orientation === mode ? 'primary' : 'secondary'}
              size="sm"
              aria-pressed={orientation === mode}
              disabled={disabled}
              onClick={() => onUpdateCanvas(applySheetOrientation(canvasSpec, mode))}
              className="capitalize"
            >
              {mode}
            </Button>
          ))}
        </div>
      </div>

      <CheckboxField
        label="Cutting guides"
        checked={canvasSpec.showCuttingGuides}
        disabled={disabled}
        onChange={(showCuttingGuides) => onUpdateCanvas({ showCuttingGuides })}
        className="text-xs"
      />
    </div>
  );
}
