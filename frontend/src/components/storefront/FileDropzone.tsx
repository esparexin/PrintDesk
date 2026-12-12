'use client';

import { useRef, useState, type ChangeEvent, type DragEvent, type Ref } from 'react';
import { ACCEPTED_UPLOAD_INPUT_ATTR } from '../../lib/orderFormatting';
import { Button } from '../ui/Button';

export interface FileDropzoneProps {
  disabled?: boolean | undefined;
  error?: string | null | undefined;
  triggerRef?: Ref<HTMLButtonElement> | undefined;
  onFilesSelected: (files: File[]) => void;
}

/**
 * Mobile-first file picker and desktop drag-and-drop surface for PDFs and photos.
 */
export function FileDropzone({
  disabled = false,
  error,
  triggerRef,
  onFilesSelected,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = '';
    if (picked.length > 0) onFilesSelected(picked);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    const dropped = Array.from(event.dataTransfer.files);
    if (dropped.length > 0) onFilesSelected(dropped);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-[var(--color-text-primary)]">
        Documents &amp; photos <span aria-hidden="true">*</span>
      </span>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-col items-start gap-2.5 rounded-[var(--radius-md)] border border-dashed p-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
          error
            ? 'border-[var(--color-danger)] bg-[var(--color-danger-bg)]'
            : dragging
              ? 'border-[var(--color-accent)] bg-[var(--color-accent-subtle)]'
              : 'border-[var(--color-border-strong)] bg-[var(--color-surface-subtle)]'
        }`}
      >
        <input
          ref={inputRef}
          id="customer-file-input"
          name="files"
          type="file"
          multiple
          tabIndex={-1}
          aria-hidden="true"
          accept={ACCEPTED_UPLOAD_INPUT_ATTR}
          disabled={disabled}
          onChange={handleChange}
          className="sr-only"
        />
        <div className="min-w-0">
          <p className="text-sm font-medium text-[var(--color-text-primary)]">
            Choose PDFs or photos
          </p>
          <p id="file-upload-policy-hint" className="text-xs text-[var(--color-text-secondary)]">
            Up to 20 files · 50 MB each · 150 MB total
          </p>
        </div>
        <Button
          {...(triggerRef ? { ref: triggerRef } : {})}
          id="customer-file-trigger"
          variant="secondary"
          disabled={disabled}
          aria-describedby="file-upload-policy-hint"
          onClick={() => inputRef.current?.click()}
          className="w-full shrink-0 scroll-mt-6 scroll-mb-28 sm:w-auto"
        >
          Select files
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs font-medium text-[var(--color-danger)]">
          {error}
        </p>
      )}
    </div>
  );
}
