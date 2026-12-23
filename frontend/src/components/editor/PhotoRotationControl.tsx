'use client';

import { useId, useState } from 'react';
import { ImageTransformSchema } from '@printdesk/contracts';
import { FormField } from '../ui/FormField';
import { RangeField } from '../ui/RangeField';

const ROTATION_SCHEMA = ImageTransformSchema.shape.rotationDeg;

export interface PhotoRotationControlProps {
  value: number;
  disabled: boolean;
  onChange: (rotationDeg: number, asGesture?: boolean) => void;
  onGestureChange?: ((active: boolean) => void) | undefined;
}

function normalizeRotationValue(deg: number): number {
  const rounded = Number(deg.toFixed(1));
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** Synchronized rotation slider and editable numeric degree input validated via shared schema. */
export function PhotoRotationControl({
  value,
  disabled,
  onChange,
  onGestureChange,
}: PhotoRotationControlProps) {
  const numberId = useId();
  const errorId = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const displayNumber = normalizeRotationValue(value);

  const commitDraft = (raw: string, asGesture: boolean) => {
    const trimmed = raw.trim();
    if (
      trimmed === '' ||
      trimmed === '-' ||
      trimmed === '+' ||
      trimmed === '.' ||
      trimmed === '-.'
    ) {
      setInvalid(false);
      return false;
    }
    const parsed = ROTATION_SCHEMA.safeParse(Number(trimmed));
    if (!parsed.success) {
      setInvalid(true);
      return false;
    }
    setInvalid(false);
    const normalized = normalizeRotationValue(parsed.data);
    if (normalized !== displayNumber) onChange(normalized, asGesture);
    return true;
  };

  return (
    <div className="flex flex-col gap-1">
      <RangeField
        label="Rotate"
        value={value}
        displayValue={`${displayNumber}°`}
        min={-180}
        max={180}
        disabled={disabled}
        onChange={(deg) => {
          setDraft(null);
          setInvalid(false);
          onChange(deg);
        }}
        headerControl={
          <div className="flex items-center gap-1">
            <div className="w-20">
              <FormField
                id={numberId}
                label="Rotate angle (degrees)"
                labelHidden
                fieldSize="compact"
                type="number"
                aria-label="Rotate angle (degrees)"
                aria-invalid={invalid ? true : undefined}
                aria-describedby={invalid ? errorId : undefined}
                min={-180}
                max={180}
                step={1}
                disabled={disabled}
                value={draft ?? String(displayNumber)}
                onFocus={() => onGestureChange?.(true)}
                onChange={(e) => {
                  const raw = e.target.value;
                  setDraft(raw);
                  commitDraft(raw, true);
                }}
                onBlur={(e) => {
                  if (draft !== null) {
                    commitDraft(e.target.value, true);
                    setDraft(null);
                  }
                  setInvalid(false);
                  onGestureChange?.(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.currentTarget.blur();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setDraft(null);
                    setInvalid(false);
                    e.currentTarget.blur();
                  }
                }}
                className="text-right tabular-nums"
              />
            </div>
            <span aria-hidden="true" className="text-[var(--color-text-primary)]">
              °
            </span>
          </div>
        }
      />
      {invalid && (
        <p
          id={errorId}
          role="alert"
          className="text-[length:var(--text-micro)] font-medium text-[var(--color-danger)]"
        >
          Enter -180° to 180°.
        </p>
      )}
    </div>
  );
}
