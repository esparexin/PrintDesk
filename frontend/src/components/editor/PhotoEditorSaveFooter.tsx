'use client';

import { Button } from '../ui/Button';
import { StickyActionFooter } from '../ui/StickyActionFooter';

/** Sticky action footer for saving, duplicating as a new layout, or printing the edited sheet. */
export function PhotoEditorSaveFooter({
  itemCount,
  pageCount,
  busyAction,
  disabled,
  hasLayoutId,
  onSaveAndPrint,
  onSaveAndClose,
  onSaveAsNew,
}: {
  itemCount: number;
  pageCount: number;
  busyAction: 'saving' | 'printing' | null;
  disabled: boolean;
  hasLayoutId: boolean;
  onSaveAndPrint: () => void;
  onSaveAndClose: () => void;
  onSaveAsNew: () => void;
}) {
  return (
    <StickyActionFooter summary={`${itemCount} photo(s) · ${pageCount} page(s)`}>
      <Button
        variant="primary"
        disabled={disabled}
        onClick={onSaveAndPrint}
        className="w-full sm:w-auto"
      >
        {busyAction === 'printing' ? 'Preparing print…' : 'Save & Print'}
      </Button>
      <Button
        variant="secondary"
        disabled={disabled}
        onClick={onSaveAndClose}
        className="w-full sm:w-auto"
      >
        {busyAction === 'saving' ? 'Saving…' : 'Save & Close'}
      </Button>
      {hasLayoutId && (
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={onSaveAsNew}
          className="w-full sm:w-auto"
        >
          Save as New
        </Button>
      )}
    </StickyActionFooter>
  );
}
