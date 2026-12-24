'use client';

import { useId, type FormEvent } from 'react';
import { useNativeModalDialog } from '../../hooks/useNativeModalDialog';
import type { useCustomerUploadOrder } from '../../hooks/useCustomerUploadOrder';
import * as uiState from '../../lib/uploadUiState';
import { StorefrontBrandTitle } from '../ui/AppShell';
import { BrandAttributionFooter } from '../ui/BrandAttributionFooter';
import { Button } from '../ui/Button';
import { useSoftKeyboardOpen } from '../ui/StickyActionFooter';
import { TransferProgressBar } from '../ui/TransferProgressBar';
import { CustomerUploadOptions } from './CustomerUploadOptions';
import { DialogCustomerNameRow } from './DialogCustomerNameRow';
import { UploadSuccessView } from './UploadSuccessView';

export interface CustomerUploadDialogProps {
  open: boolean;
  shopName: string;
  state: ReturnType<typeof useCustomerUploadOrder>;
  onClose: () => void;
  onDone: () => void;
}

/** Full-screen mobile-first file submission and verified success confirmation dialog. */
export function CustomerUploadDialog({
  open,
  shopName,
  state,
  onClose,
  onDone,
}: CustomerUploadDialogProps) {
  const dialogRef = useNativeModalDialog(open);
  const titleId = useId();
  const formId = useId();
  const keyboardOpen = useSoftKeyboardOpen();
  const { createdOrder, phase, transferSummary: summary } = state;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const res = await state.submitOrder();
    if (!res.valid) uiState.focusFormFieldByError(dialogRef.current, res.firstErrorField);
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (createdOrder) onDone();
        else if (!state.isBusy) onClose();
      }}
      onClick={(event) => {
        if (!state.isBusy && !createdOrder && event.target === dialogRef.current) onClose();
      }}
      className="m-0 hidden h-dvh w-full max-h-none max-w-none flex-col overflow-hidden bg-[var(--color-surface)] p-0 text-[var(--color-text-primary)] shadow-[var(--shadow-md)] open:flex sm:m-auto sm:h-auto sm:max-h-[90dvh] sm:w-[min(100%-2rem,34rem)] sm:rounded-[var(--radius-lg)] sm:border sm:border-[var(--color-border-subtle)]"
    >
      <header className="shrink-0 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)]">
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 sm:px-5">
          <StorefrontBrandTitle
            shopName={shopName}
            headingId={createdOrder ? undefined : titleId}
          />
          {!createdOrder && (
            <Button
              variant="secondary"
              size="sm"
              disabled={state.isBusy}
              onClick={onClose}
              aria-label="Close"
              className="min-w-11 shrink-0"
            >
              Close
            </Button>
          )}
        </div>
        {!createdOrder && (
          <DialogCustomerNameRow
            value={state.form.customerName}
            disabled={state.isBusy}
            error={state.fieldErrors['customerName'] ?? null}
            onSave={(next) => state.updateField('customerName', next)}
          />
        )}
      </header>

      {createdOrder ? (
        <UploadSuccessView
          shopName={shopName}
          filesCount={createdOrder.filesCount}
          totalBytes={summary.totalBytes}
          headingId={titleId}
          onDone={onDone}
        />
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3.5 sm:px-5">
            <CustomerUploadOptions formId={formId} state={state} onSubmit={handleSubmit} />
          </div>

          <footer className="shrink-0 border-t border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-4 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:px-5">
            {state.isBusy && (
              <TransferProgressBar
                label="Overall upload progress"
                detailText={
                  phase === 'uploading'
                    ? `Uploading ${summary.activeStep} of ${summary.totalFiles}`
                    : uiState.getCustomerUploadCtaLabel(phase, summary)
                }
                valuePercent={phase === 'uploading' ? summary.percent : null}
                onCancel={state.cancelSubmission}
                className="mb-2"
              />
            )}
            <Button
              type="submit"
              form={formId}
              variant="primary"
              disabled={state.isBusy || state.files.length === 0}
              className="w-full"
            >
              {uiState.getCustomerUploadCtaLabel(phase, summary)}
            </Button>
            {uiState.getPhaseAnnouncement(phase, summary) && (
              <span className="sr-only" role="status" aria-live="polite">
                {uiState.getPhaseAnnouncement(phase, summary)}
              </span>
            )}
          </footer>
        </>
      )}
      {(!keyboardOpen || createdOrder) && <BrandAttributionFooter variant="customer" asBar />}
    </dialog>
  );
}
