'use client';

import { useId, useState } from 'react';
import type { PHOTO_FRAME_MM_SCHEMA, PhysicalDimensionUnit } from '@printdesk/contracts';
import { fromMillimeters, toMillimeters } from '@printdesk/print-engine';
import { FormField } from '../ui/FormField';

export function PhysicalMeasureInput({
  label,
  mm,
  unit,
  schema,
  disabled,
  onChange,
}: {
  label: string;
  mm: number;
  unit: PhysicalDimensionUnit;
  schema: typeof PHOTO_FRAME_MM_SCHEMA;
  disabled: boolean;
  onChange: (mm: number) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const min = fromMillimeters(schema.minValue!, unit);
  const max = fromMillimeters(schema.maxValue!, unit);
  return (
    <FormField
      id={id}
      label={`${label} (${unit})`}
      error={invalid ? `Enter ${min}–${max} ${unit}.` : null}
      type="number"
      min={min}
      max={max}
      step="any"
      disabled={disabled}
      value={draft ?? String(fromMillimeters(mm, unit))}
      onChange={(e) => {
        setInvalid(false);
        setDraft(e.target.value);
      }}
      onBlur={(e) => {
        if (draft === null) return;
        const parsed = schema.safeParse(toMillimeters(e.target.valueAsNumber, unit));
        setDraft(null);
        setInvalid(!parsed.success);
        if (parsed.success) onChange(parsed.data);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      className="tabular-nums"
    />
  );
}
