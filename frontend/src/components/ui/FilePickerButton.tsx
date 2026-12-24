'use client';

import { useId, useRef } from 'react';
import { Button } from './Button';

export interface FilePickerButtonProps {
  id?: string | undefined;
  label: string;
  ariaLabel?: string | undefined;
  title?: string | undefined;
  accept: string;
  multiple?: boolean | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
  onSelectFile?: ((file: File) => void) | undefined;
  onSelectFiles?: ((files: File[]) => void) | undefined;
}

/** Accessible hidden file-input trigger wrapped in our centralized Button primitive. */
export function FilePickerButton({
  id,
  label,
  ariaLabel,
  title,
  accept,
  multiple = false,
  disabled = false,
  className = '',
  onSelectFile,
  onSelectFiles,
}: FilePickerButtonProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        multiple={multiple}
        aria-hidden="true"
        tabIndex={-1}
        disabled={disabled}
        className="sr-only"
        onChange={(event) => {
          const picked = event.target.files ? Array.from(event.target.files) : [];
          event.target.value = '';
          if (picked.length === 0) return;
          onSelectFiles?.(picked);
          if (picked[0]) onSelectFile?.(picked[0]);
        }}
      />
      <Button
        id={id}
        type="button"
        variant="secondary"
        size="sm"
        disabled={disabled}
        aria-label={ariaLabel}
        title={title}
        className={className}
        onClick={() => inputRef.current?.click()}
      >
        {label}
      </Button>
    </>
  );
}
