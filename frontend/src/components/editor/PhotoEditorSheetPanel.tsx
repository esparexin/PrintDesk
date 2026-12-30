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

/** Compact paper size selector, orientation toggle, and cutting guides toggle for toolbar use. */
export function PhotoEditorSheetPanel({
  canvasSpec,
  disabled,
  onUpdateCanvas,
}: PhotoEditorSheetPanelProps) {
  const orientation = resolveSheetOrientation(canvasSpec);

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <div className="w-40 sm:w-44">
        <SelectField
          id="editor-sheet-preset"
          label="Paper Sizes"
          labelHidden
          aria-label="Paper Sizes"
          value={canvasSpec.presetId}
          disabled={disabled}
          onChange={(e) => {
            const dims = resolveSheetPresetDimensions(e.target.value, orientation);
            if (dims) onUpdateCanvas({ presetId: e.target.value, ...dims });
          }}
          options={STANDARD_SHEET_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
          className="sm:min-h-9 sm:py-1"
        />
      </div>

      <div role="group" aria-label="Paper orientation" className="flex items-center gap-1">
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

      <CheckboxField
        label="Cutting guides"
        checked={canvasSpec.showCuttingGuides}
        disabled={disabled}
        onChange={(showCuttingGuides) => onUpdateCanvas({ showCuttingGuides })}
        className="text-xs whitespace-nowrap"
      />
    </div>
  );
}
