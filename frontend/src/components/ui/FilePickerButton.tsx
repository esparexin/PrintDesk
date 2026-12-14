'use client';

import { useId, useRef } from 'react';
import { Button } from './Button';

export interface FilePickerButtonProps {
  label: string;
  accept: string;
  disabled?: boolean;
  onSelectFile: (file: File) => void;
}

/** Accessible hidden file-input trigger wrapped in our centralized Button primitive. */
export function FilePickerButton({
  label,
  accept,
  disabled = false,
  onSelectFile,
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
        aria-label={label}
        tabIndex={-1}
        disabled={disabled}
        className="sr-only"
        onChange={(event) => {
          const picked = event.target.files?.[0];
          event.target.value = '';
          if (picked) onSelectFile(picked);
        }}
      />
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        {label}
      </Button>
    </>
  );
}
