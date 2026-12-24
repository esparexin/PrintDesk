'use client';

import type { FormEventHandler } from 'react';
import type { useCustomerUploadOrder } from '../../hooks/useCustomerUploadOrder';
import { EXPIRY_SELECT_OPTIONS, parseExpiryHoursValue } from '../../lib/orderFormatting';
import { SelectField } from '../ui/SelectField';
import { StatusBanner } from '../ui/StatusBanner';
import { TextareaField } from '../ui/TextareaField';
import { CustomerUploadNotice } from './CustomerUploadNotice';
import { DownloadConsentControl } from './DownloadConsentControl';
import { SelectedFileList } from './SelectedFileList';

export interface CustomerUploadOptionsProps {
  formId: string;
  state: ReturnType<typeof useCustomerUploadOrder>;
  onSubmit: FormEventHandler<HTMLFormElement>;
}

/**
 * Scrollable Step 2 file list, instructions, retention timer, and explicit download consent form.
 */
export function CustomerUploadOptions({ formId, state, onSubmit }: CustomerUploadOptionsProps) {
  return (
    <form id={formId} noValidate onSubmit={onSubmit} className="flex flex-col gap-3.5">
      <SelectedFileList
        items={state.files}
        disabled={state.isBusy}
        onAddFiles={state.addFiles}
        onRemove={state.removeFile}
        onRetryFailed={() => void state.submitOrder()}
      />
      {state.fieldErrors['files'] && (
        <p role="alert" className="text-xs font-medium text-[var(--color-danger)]">
          {state.fieldErrors['files']}
        </p>
      )}
      <TextareaField
        id="print-instructions"
        name="printInstructions"
        label="Print instructions (optional)"
        rows={2}
        maxLength={1000}
        placeholder="e.g. 2 copies, A4, black & white"
        value={state.form.printInstructions}
        disabled={state.isBusy}
        error={state.fieldErrors['printInstructions'] ?? null}
        onChange={(e) => state.updateField('printInstructions', e.target.value)}
      />
      <SelectField
        id="expiry-hours"
        name="expiryHours"
        label="Delete files after"
        disabled={state.isBusy}
        value={String(state.form.expiryHours)}
        options={EXPIRY_SELECT_OPTIONS}
        onChange={(e) => state.updateField('expiryHours', parseExpiryHoursValue(e.target.value))}
      />
      <DownloadConsentControl
        mode="checkbox"
        authorized={state.form.downloadAuthorized}
        disabled={state.isBusy}
        onChange={(checked) => state.updateField('downloadAuthorized', checked)}
      />
      <CustomerUploadNotice />
      {state.bannerMessage && (
        <StatusBanner tone={state.bannerTone} message={state.bannerMessage} />
      )}
    </form>
  );
}
