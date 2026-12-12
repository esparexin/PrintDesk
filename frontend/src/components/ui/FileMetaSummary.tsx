import { formatFileSize } from '../../lib/orderFormatting';

export interface FileMetaSummaryProps {
  filename: string;
  sizeBytes: number;
  statusLabel: string;
  statusToneClassName?: string | undefined;
}

/** Displays filename, formatted byte size, and status label with truncation safety. */
export function FileMetaSummary({
  filename,
  sizeBytes,
  statusLabel,
  statusToneClassName,
}: FileMetaSummaryProps) {
  return (
    <div className="min-w-0 flex-1">
      <p className="truncate font-medium text-[var(--color-text-primary)]">{filename}</p>
      <p className="text-xs text-[var(--color-text-secondary)]">
        <span className="tabular-nums">{formatFileSize(sizeBytes)}</span>
        {' · '}
        <span className={statusToneClassName}>{statusLabel}</span>
      </p>
    </div>
  );
}
