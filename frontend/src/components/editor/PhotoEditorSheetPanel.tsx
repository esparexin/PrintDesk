'use client';

import {
  PHYSICAL_DIMENSION_UNITS,
  STANDARD_SHEET_PRESETS,
  type PhysicalDimensionUnit,
  type SheetCanvasSpec,
} from '@printdesk/contracts';
import { CheckboxField } from '../ui/CheckboxField';
import { SelectField } from '../ui/SelectField';

export interface PhotoEditorSheetPanelProps {
  canvasSpec: SheetCanvasSpec;
  disabled: boolean;
  onUpdateCanvas: (patch: Partial<SheetCanvasSpec>) => void;
}

/** Physical paper size selector and sheet display options (units, cutting guides, snap). */
export function PhotoEditorSheetPanel({
  canvasSpec,
  disabled,
  onUpdateCanvas,
}: PhotoEditorSheetPanelProps) {
  return (
    <div className="flex flex-col gap-3 text-xs">
      <SelectField
        id="editor-sheet-preset"
        label="Paper Sizes"
        value={canvasSpec.presetId}
        disabled={disabled}
        onChange={(e) => {
          const p = STANDARD_SHEET_PRESETS.find((s) => s.id === e.target.value);
          if (p) onUpdateCanvas({ presetId: p.id, widthMm: p.widthMm, heightMm: p.heightMm });
        }}
        options={STANDARD_SHEET_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
      />

      <SelectField
        id="editor-dim-unit"
        label="Units"
        value={canvasSpec.unit}
        disabled={disabled}
        onChange={(e) => onUpdateCanvas({ unit: e.target.value as PhysicalDimensionUnit })}
        options={PHYSICAL_DIMENSION_UNITS.map((u) => ({ value: u, label: u }))}
      />

      <div className="flex flex-wrap items-center gap-3">
        <CheckboxField
          label="Cutting guides"
          checked={canvasSpec.showCuttingGuides}
          disabled={disabled}
          onChange={(showCuttingGuides) => onUpdateCanvas({ showCuttingGuides })}
          className="text-xs"
        />
        <CheckboxField
          label="Snap"
          checked={canvasSpec.snapEnabled}
          disabled={disabled}
          onChange={(snapEnabled) => onUpdateCanvas({ snapEnabled })}
          className="text-xs"
        />
      </div>
    </div>
  );
}
