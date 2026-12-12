'use client';

import { PRINT_POLICY, type PrintPreferences } from '@printdesk/contracts';
import { PAPER_SIZE_OPTIONS, PRINT_SELECT_LISTS } from '../../lib/print/printPreferences';
import { SelectField } from '../ui/SelectField';

export interface PrintSettingsPanelProps {
  prefs: PrintPreferences;
  disabled: boolean;
  onChange: (patch: Partial<PrintPreferences>) => void;
}

/**
 * Compact print preferences panel distinguishing app-controlled layout from browser/OS printer controls.
 */
export function PrintSettingsPanel({ prefs, disabled, onChange }: PrintSettingsPanelProps) {
  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-3">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2">
        <SelectField
          id="print-paper-size"
          label="Paper size"
          value={prefs.paperSize}
          disabled={disabled}
          onChange={(e) => onChange({ paperSize: e.target.value as PrintPreferences['paperSize'] })}
          options={PAPER_SIZE_OPTIONS}
        />
        <SelectField
          id="print-orientation"
          label="Orientation"
          value={prefs.orientation}
          disabled={disabled}
          onChange={(e) =>
            onChange({ orientation: e.target.value as PrintPreferences['orientation'] })
          }
          options={[...PRINT_SELECT_LISTS.orientations]}
        />
        <SelectField
          id="print-scaling"
          label="Scaling (images)"
          value={prefs.scaling}
          disabled={disabled}
          onChange={(e) => onChange({ scaling: e.target.value as PrintPreferences['scaling'] })}
          options={[...PRINT_SELECT_LISTS.scalings]}
        />
        <SelectField
          id="print-color-mode"
          label="Color mode"
          value={prefs.colorMode}
          disabled={disabled}
          onChange={(e) => onChange({ colorMode: e.target.value as PrintPreferences['colorMode'] })}
          options={[...PRINT_SELECT_LISTS.colorModes]}
        />
        <SelectField
          id="print-duplex"
          label="Sides (target)"
          value={prefs.duplex}
          disabled={disabled}
          onChange={(e) => onChange({ duplex: e.target.value as PrintPreferences['duplex'] })}
          options={[...PRINT_SELECT_LISTS.duplexModes]}
        />
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="print-copies"
            className="text-xs font-medium text-[var(--color-text-secondary)]"
          >
            Requested copies
          </label>
          <input
            id="print-copies"
            type="number"
            min={PRINT_POLICY.minCopies}
            max={PRINT_POLICY.maxCopies}
            disabled={disabled}
            value={prefs.copies}
            onChange={(e) => onChange({ copies: Number(e.target.value) || 1 })}
            className="min-h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-base text-[var(--color-text-primary)] sm:text-sm"
          />
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
        App applies paper ratio, orientation, and image fit/B&amp;W preview. Select target printer,
        PDF page ranges, final copies ({prefs.copies}), and duplex in your browser print dialog.
      </p>
    </div>
  );
}
