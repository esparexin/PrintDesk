'use client';

import { STANDARD_SHEET_PRESETS, type SheetCanvasSpec } from '@printdesk/contracts';
import { CheckboxField } from '../ui/CheckboxField';
import { SelectField } from '../ui/SelectField';

export interface PhotoEditorSheetPanelProps {
  canvasSpec: SheetCanvasSpec;
  disabled: boolean;
  onUpdateCanvas: (patch: Partial<SheetCanvasSpec>) => void;
}

/** Minimal physical paper size selector and opt-in cutting guides toggle. */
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
