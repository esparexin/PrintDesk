'use client';

import { useId, useState, type CSSProperties } from 'react';
import { ImageTransformSchema } from '@printdesk/contracts';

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
  const sliderId = useId();
  const numberId = useId();
  const errorId = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);

  const clamped = Math.min(180, Math.max(-180, value));
  const progressPct = ((clamped + 180) / 360) * 100;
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
    <div className="flex flex-col gap-1 text-xs">
      <div className="flex items-center justify-between gap-2 font-medium text-[var(--color-text-secondary)]">
        <label htmlFor={sliderId}>Rotate</label>
        <div className="flex items-center gap-1">
          <input
            id={numberId}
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
            className={`min-h-11 w-20 rounded-[var(--radius-sm)] border bg-[var(--color-surface)] px-2 py-1 text-right text-base font-medium tabular-nums text-[var(--color-text-primary)] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-7 sm:w-16 sm:text-xs ${
              invalid ? 'border-[var(--color-danger)]' : 'border-[var(--color-border-strong)]'
            }`}
          />
          <span aria-hidden="true" className="text-[var(--color-text-primary)]">
            °
          </span>
        </div>
      </div>
      <input
        id={sliderId}
        type="range"
        min={-180}
        max={180}
        step={1}
        disabled={disabled}
        value={clamped}
        aria-valuetext={`${displayNumber}°`}
        onChange={(e) => {
          setDraft(null);
          setInvalid(false);
          onChange(Number(e.target.value));
        }}
        style={{ '--slider-progress': `${progressPct}%` } as CSSProperties}
        className="pd-range min-h-11 w-full disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-8"
      />
      {invalid && (
        <p id={errorId} role="alert" className="text-[11px] font-medium text-[var(--color-danger)]">
          Enter -180° to 180°.
        </p>
      )}
    </div>
  );
}
