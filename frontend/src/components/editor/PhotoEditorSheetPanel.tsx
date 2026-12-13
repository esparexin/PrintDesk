'use client';

import {
  PHYSICAL_DIMENSION_UNITS,
  STANDARD_SHEET_PRESETS,
  type PhysicalDimensionUnit,
  type SheetCanvasSpec,
} from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { SelectField } from '../ui/SelectField';
import { PhysicalDimensionInputs } from './PhysicalDimensionInputs';
import { SheetAutoArrangeBar } from './SheetAutoArrangeBar';

export interface PhotoEditorSheetPanelProps {
  canvasSpec: SheetCanvasSpec;
  selectedCount: number;
  clipboardCount: number;
  totalItems: number;
  disabled: boolean;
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

/** Sheet preset, physical dimensions, snapping, cutting guides, layer order, and auto-arrange panel. */
export function PhotoEditorSheetPanel(props: PhotoEditorSheetPanelProps) {
  const { canvasSpec, selectedCount, clipboardCount, totalItems, disabled } = props;
  const actions: Array<{ label: string; off: boolean; run: () => void; danger?: boolean }> = [
    { label: 'Duplicate', off: selectedCount === 0, run: props.onDuplicate },
    { label: 'Copy', off: selectedCount === 0, run: props.onCopy },
    { label: `Paste (${clipboardCount})`, off: clipboardCount === 0, run: props.onPaste },
    { label: 'Front', off: selectedCount === 0, run: () => props.onReorder('front') },
    { label: 'Back', off: selectedCount === 0, run: () => props.onReorder('back') },
    {
      label: 'Remove',
      off: totalItems <= 1 || selectedCount === 0,
      run: props.onDelete,
      danger: true,
    },
  ];

  return (
    <div className="flex flex-col gap-3 text-xs">
      <div className="grid grid-cols-2 gap-2">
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
        minMm={10}
        disabled={disabled}
        onChange={(widthMm, heightMm) => props.onUpdateCanvas({ widthMm, heightMm })}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-1.5 text-[var(--color-text-primary)]">
          <input
            type="checkbox"
            disabled={disabled}
            checked={canvasSpec.showCuttingGuides}
            onChange={(e) => props.onUpdateCanvas({ showCuttingGuides: e.target.checked })}
          />
          Cutting guides
        </label>
        <label className="flex items-center gap-1.5 text-[var(--color-text-primary)]">
          <input
            type="checkbox"
            disabled={disabled}
            checked={canvasSpec.snapEnabled}
            onChange={(e) => props.onUpdateCanvas({ snapEnabled: e.target.checked })}
          />
          Snap
        </label>
        <label className="flex items-center gap-1 text-[var(--color-text-secondary)]">
          Gap mm
          <input
            type="number"
            min={0}
            max={30}
            disabled={disabled}
            value={canvasSpec.spacingMm}
            onChange={(e) =>
              props.onUpdateCanvas({ spacingMm: Math.max(0, Number(e.target.value) || 0) })
            }
            className="min-h-9 w-14 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-1.5 text-sm text-[var(--color-text-primary)]"
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {actions.map((act) => (
          <Button
            key={act.label}
            variant={act.danger ? 'danger' : 'secondary'}
            disabled={disabled || act.off}
            onClick={act.run}
          >
            {act.label}
          </Button>
        ))}
      </div>

      <SheetAutoArrangeBar disabled={disabled} onAutoArrange={props.onAutoArrange} />
    </div>
  );
}
