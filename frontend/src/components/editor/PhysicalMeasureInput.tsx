'use client';

import { useId, useState } from 'react';
import type { PHOTO_FRAME_MM_SCHEMA } from '@printdesk/contracts';
import { FormField } from '../ui/FormField';

export function PhysicalMeasureInput({
  label,
  mm,
  schema,
  disabled,
  onChange,
}: {
  label: string;
  mm: number;
  schema: typeof PHOTO_FRAME_MM_SCHEMA;
  disabled: boolean;
  onChange: (mm: number) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const min = schema.minValue!;
  const max = schema.maxValue!;
  return (
    <FormField
      id={id}
      label={`${label} (mm)`}
      error={invalid ? `Enter ${min}–${max} mm.` : null}
      type="number"
      min={min}
      max={max}
      step="any"
      disabled={disabled}
      value={draft ?? String(Number(mm.toFixed(2)))}
      onChange={(e) => {
        setInvalid(false);
        setDraft(e.target.value);
      }}
      onBlur={(e) => {
        if (draft === null) return;
        const parsed = schema.safeParse(e.target.valueAsNumber);
        setDraft(null);
        setInvalid(!parsed.success);
        if (parsed.success) onChange(Number(parsed.data.toFixed(2)));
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
