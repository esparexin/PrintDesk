'use client';

import type { PHOTO_FRAME_MM_SCHEMA, PhysicalDimensionUnit } from '@printdesk/contracts';
import { PhysicalMeasureInput } from './PhysicalMeasureInput';

interface PhysicalDimensionInputsProps {
  widthMm: number;
  heightMm: number;
  unit: PhysicalDimensionUnit;
  schema: typeof PHOTO_FRAME_MM_SCHEMA;
  disabled: boolean;
  onChange: (axis: 'widthMm' | 'heightMm', valueMm: number) => void;
}

export function PhysicalDimensionInputs({
  widthMm,
  heightMm,
  unit,
  schema,
  disabled,
  onChange,
}: PhysicalDimensionInputsProps) {
  const fields = [
    { axis: 'widthMm', label: 'Width', mm: widthMm },
    { axis: 'heightMm', label: 'Height', mm: heightMm },
  ] as const;
  return (
    <div className="grid grid-cols-2 gap-2">
      {fields.map(({ axis, label, mm }) => (
        <PhysicalMeasureInput
          key={axis}
          label={label}
          mm={mm}
          unit={unit}
          schema={schema}
          disabled={disabled}
          onChange={(next) => onChange(axis, next)}
        />
      ))}
    </div>
  );
}
