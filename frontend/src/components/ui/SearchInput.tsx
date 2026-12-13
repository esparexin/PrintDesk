'use client';

import { useId } from 'react';

export interface SearchInputProps {
  id?: string | undefined;
  label: string;
  value: string;
  placeholder?: string | undefined;
  disabled?: boolean | undefined;
  onChange: (value: string) => void;
  onClear?: (() => void) | undefined;
  className?: string | undefined;
}

/**
 * Accessible search input with leading search icon and inline clear trigger.
 */
export function SearchInput({
  id,
  label,
  value,
  placeholder = 'Search…',
  disabled = false,
  onChange,
  onClear,
  className = '',
}: SearchInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <div className={`relative flex min-w-0 flex-1 items-center ${className}`}>
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--color-text-secondary)]"
        fill="none"
      >
        <path
          d="M14.5 14.5L18 18M16 9.5a6.5 6.5 0 11-13 0 6.5 6.5 0 0113 0z"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      </svg>
      <input
        id={inputId}
        type="search"
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={`min-h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] py-2 pl-9 text-base text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)] disabled:cursor-not-allowed disabled:bg-[var(--color-surface-subtle)] sm:text-sm ${
          value && onClear ? 'pr-10' : 'pr-3'
        }`}
      />
      {value && onClear && (
        <button
          type="button"
          disabled={disabled}
          aria-label="Clear search"
          onClick={onClear}
          className="absolute right-1 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)] disabled:opacity-50"
        >
          <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4" fill="none">
            <path
              d="M4 4l8 8M12 4l-8 8"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </button>
      )}
    </div>
  );
}
