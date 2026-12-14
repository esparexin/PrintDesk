import type { ReactNode } from 'react';

export interface RadioGroupOption<T extends string> {
  value: T;
  label: string;
  trailing?: ReactNode;
  description?: string;
}

export interface RadioGroupFieldProps<T extends string> {
  legend: string;
  name: string;
  value: T;
  options: readonly RadioGroupOption<T>[];
  onChange: (value: T) => void;
  columns?: 1 | 2;
}

/** Accessible radio card/option group wrapped in semantic fieldset + legend. */
export function RadioGroupField<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
  columns = 2,
}: RadioGroupFieldProps<T>) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
        {legend}
      </legend>
      <div
        className={columns === 2 ? 'grid grid-cols-1 gap-3 sm:grid-cols-2' : 'flex flex-col gap-2'}
      >
        {options.map((opt) => {
          const checked = opt.value === value;
          return (
            <label
              key={opt.value}
              className={`flex min-h-11 cursor-pointer flex-col gap-1 rounded-[var(--radius-md)] border p-3 transition-colors ${
                checked
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent-subtle)]'
                  : 'border-[var(--color-border-subtle)] bg-[var(--color-surface)]'
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-semibold text-[var(--color-text-primary)]">
                  <input
                    type="radio"
                    name={name}
                    value={opt.value}
                    checked={checked}
                    onChange={() => onChange(opt.value)}
                    className="accent-[var(--color-accent)]"
                  />
                  {opt.label}
                </span>
                {opt.trailing}
              </span>
              {opt.description && (
                <span className="text-xs text-[var(--color-text-secondary)]">
                  {opt.description}
                </span>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
