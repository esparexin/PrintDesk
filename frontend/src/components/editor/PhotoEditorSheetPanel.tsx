'use client';

import {
  PHYSICAL_DIMENSION_UNITS,
  STANDARD_SHEET_PRESETS,
  SHEET_DIMENSION_MM_SCHEMA,
  SHEET_SPACING_MM_SCHEMA,
  type PhysicalDimensionUnit,
  type SheetCanvasSpec,
} from '@printdesk/contracts';
import { StatusBanner } from '../ui/StatusBanner';
import { Button } from '../ui/Button';
import { CheckboxField } from '../ui/CheckboxField';
import { SelectField } from '../ui/SelectField';
import { PhysicalDimensionInputs } from './PhysicalDimensionInputs';
import { SheetAutoArrangeBar } from './SheetAutoArrangeBar';
import { PhysicalMeasureInput } from './PhysicalMeasureInput';

export interface PhotoEditorSheetPanelProps {
  canvasSpec: SheetCanvasSpec;
  selectedCount: number;
  clipboardCount: number;
  totalItems: number;
  disabled: boolean;
  arrangeLimited?: boolean;
  onUpdateCanvas: (patch: Partial<SheetCanvasSpec>) => void;
  onDuplicate: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onDelete: () => void;
  onReorder: (dir: 'front' | 'back') => void;
  onAutoArrange: (
    mode: { kind: 'count'; copiesPerTemplate: number } | { kind: 'fill_page' },
  ) => void;
}

export function PhotoEditorSheetPanel(props: PhotoEditorSheetPanelProps) {
  const { canvasSpec, selectedCount, clipboardCount, totalItems, disabled } = props;
  const primaryActions = [
    { label: 'Duplicate', off: selectedCount === 0, run: props.onDuplicate, danger: false },
    {
      label: 'Remove',
      off: totalItems <= 1 || selectedCount === 0,
      run: props.onDelete,
      danger: true,
    },
  ];
  const secondaryActions = [
    { label: 'Copy', off: selectedCount === 0, run: props.onCopy },
    { label: `Paste (${clipboardCount})`, off: clipboardCount === 0, run: props.onPaste },
    { label: 'Front', off: selectedCount === 0, run: () => props.onReorder('front') },
    { label: 'Back', off: selectedCount === 0, run: () => props.onReorder('back') },
  ];

  const renderActionRow = (
    list: ((typeof primaryActions)[number] | (typeof secondaryActions)[number])[],
  ) => (
    <div className="grid grid-cols-2 gap-1.5">
      {list.map((act) => (
        <Button
          key={act.label}
          variant={'danger' in act && act.danger ? 'danger' : 'secondary'}
          size="sm"
          disabled={disabled || act.off}
          onClick={act.run}
        >
          {act.label}
        </Button>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-3 text-xs">
      <div className="grid grid-cols-[1fr_5.5rem] gap-2">
        <SelectField
          id="editor-sheet-preset"
          label="Sheet preset"
          value={canvasSpec.presetId}
          disabled={disabled}
          onChange={(e) => {
            const p = STANDARD_SHEET_PRESETS.find((s) => s.id === e.target.value);
            if (p)
              props.onUpdateCanvas({ presetId: p.id, widthMm: p.widthMm, heightMm: p.heightMm });
          }}
          options={STANDARD_SHEET_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
        />
        <SelectField
          id="editor-dim-unit"
          label="Units"
          value={canvasSpec.unit}
          disabled={disabled}
          onChange={(e) => props.onUpdateCanvas({ unit: e.target.value as PhysicalDimensionUnit })}
          options={PHYSICAL_DIMENSION_UNITS.map((u) => ({ value: u, label: u }))}
        />
      </div>

      <PhysicalDimensionInputs
        widthMm={canvasSpec.widthMm}
        heightMm={canvasSpec.heightMm}
        unit={canvasSpec.unit}
        schema={SHEET_DIMENSION_MM_SCHEMA}
        disabled={disabled}
        onChange={(axis, mm) => props.onUpdateCanvas({ [axis]: mm })}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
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
        <PhysicalMeasureInput
          label="Gap"
          unit="mm"
          schema={SHEET_SPACING_MM_SCHEMA}
          mm={canvasSpec.spacingMm}
          disabled={disabled}
          onChange={(spacingMm) => props.onUpdateCanvas({ spacingMm })}
        />
      </div>

      {renderActionRow(primaryActions)}

      {props.arrangeLimited && (
        <StatusBanner
          tone="warning"
          message="Some copies could not fit within the print layout limits."
        />
      )}
      <SheetAutoArrangeBar disabled={disabled} onAutoArrange={props.onAutoArrange} />

      <details className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] px-2.5 py-1.5">
        <summary className="cursor-pointer select-none font-medium text-[var(--color-text-secondary)]">
          Clipboard & layer order
        </summary>
        <div className="mt-2">{renderActionRow(secondaryActions)}</div>
      </details>
    </div>
  );
}
