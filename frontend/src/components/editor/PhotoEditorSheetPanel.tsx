'use client';

import {
  PHYSICAL_DIMENSION_UNITS,
  STANDARD_SHEET_PRESETS,
  SHEET_DIMENSION_MM_SCHEMA,
  SHEET_SPACING_MM_SCHEMA,
  type PhysicalDimensionUnit,
  type SheetCanvasSpec,
} from '@printdesk/contracts';
import { CheckboxField } from '../ui/CheckboxField';
import { DisclosureSection } from '../ui/DisclosureSection';
import { SelectField } from '../ui/SelectField';
import { StatusBanner } from '../ui/StatusBanner';
import { PhysicalDimensionInputs } from './PhysicalDimensionInputs';
import { PhysicalMeasureInput } from './PhysicalMeasureInput';
import { SheetAutoArrangeBar } from './SheetAutoArrangeBar';

export interface PhotoEditorSheetPanelProps {
  canvasSpec: SheetCanvasSpec;
  disabled: boolean;
  arrangeLimited?: boolean;
  onUpdateCanvas: (patch: Partial<SheetCanvasSpec>) => void;
  onAutoArrange: (
    mode: { kind: 'count'; copiesPerTemplate: number } | { kind: 'fill_page' },
  ) => void;
}

/** Paper format, multi-copy arrangement, and collapsible layout options (units, gap, snap, guides). */
export function PhotoEditorSheetPanel(props: PhotoEditorSheetPanelProps) {
  const { canvasSpec, disabled } = props;

  return (
    <div className="flex flex-col gap-3 text-xs">
      <SelectField
        id="editor-sheet-preset"
        label="Sheet preset"
        value={canvasSpec.presetId}
        disabled={disabled}
        onChange={(e) => {
          const p = STANDARD_SHEET_PRESETS.find((s) => s.id === e.target.value);
          if (p) props.onUpdateCanvas({ presetId: p.id, widthMm: p.widthMm, heightMm: p.heightMm });
        }}
        options={STANDARD_SHEET_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
      />

      <PhysicalDimensionInputs
        widthMm={canvasSpec.widthMm}
        heightMm={canvasSpec.heightMm}
        unit={canvasSpec.unit}
        schema={SHEET_DIMENSION_MM_SCHEMA}
        disabled={disabled}
        onChange={(axis, mm) => props.onUpdateCanvas({ [axis]: mm })}
      />

      {props.arrangeLimited && (
        <StatusBanner
          tone="warning"
          message="Some copies could not fit within the print layout limits."
        />
      )}
      <SheetAutoArrangeBar disabled={disabled} onAutoArrange={props.onAutoArrange} />

      <DisclosureSection title="Layout options" variant="nested" defaultOpen={false}>
        <div className="flex flex-col gap-2.5">
          <div className="grid grid-cols-2 gap-2">
            <SelectField
              id="editor-dim-unit"
              label="Units"
              value={canvasSpec.unit}
              disabled={disabled}
              onChange={(e) =>
                props.onUpdateCanvas({ unit: e.target.value as PhysicalDimensionUnit })
              }
              options={PHYSICAL_DIMENSION_UNITS.map((u) => ({ value: u, label: u }))}
            />
            <PhysicalMeasureInput
              label="Gap"
              unit="mm"
              schema={SHEET_SPACING_MM_SCHEMA}
              mm={canvasSpec.spacingMm}
              disabled={disabled}
              onChange={(spacingMm) => props.onUpdateCanvas({ spacingMm })}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <CheckboxField
              label="Cutting guides"
              checked={canvasSpec.showCuttingGuides}
              disabled={disabled}
              onChange={(showCuttingGuides) => props.onUpdateCanvas({ showCuttingGuides })}
              className="text-xs"
            />
            <CheckboxField
              label="Snap"
              checked={canvasSpec.snapEnabled}
              disabled={disabled}
              onChange={(snapEnabled) => props.onUpdateCanvas({ snapEnabled })}
              className="text-xs"
            />
          </div>
        </div>
      </DisclosureSection>
    </div>
  );
}
