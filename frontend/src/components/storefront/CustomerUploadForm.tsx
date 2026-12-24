'use client';

import dynamic from 'next/dynamic';
import { useRef, type FormEvent } from 'react';
import type { PublicShopDto } from '@printdesk/contracts';
import { EXPIRY_SELECT_OPTIONS, parseExpiryHoursValue } from '../../lib/orderFormatting';
import {
  useCustomerUploadOrder,
  type PresignedUploadTransport,
} from '../../hooks/useCustomerUploadOrder';
import * as uiState from '../../lib/uploadUiState';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';
import { Panel } from '../ui/Panel';
import { SelectField } from '../ui/SelectField';
import { StatusBanner } from '../ui/StatusBanner';
import { StickyActionFooter } from '../ui/StickyActionFooter';
import { TextareaField } from '../ui/TextareaField';
import { TransferProgressBar } from '../ui/TransferProgressBar';
import { CustomerUploadNotice } from './CustomerUploadNotice';
import { DownloadConsentControl } from './DownloadConsentControl';
import { FileDropzone } from './FileDropzone';
import { SelectedFileList } from './SelectedFileList';

const OrderConfirmationView = dynamic(() =>
  import('./OrderConfirmationView').then((mod) => mod.OrderConfirmationView),
);

export interface CustomerUploadFormProps {
  shop: PublicShopDto;
  transport?: PresignedUploadTransport;
}

/** Mobile-first upload form with sticky safe-area CTA, real byte progress, and inline recovery. */
export function CustomerUploadForm({ shop, transport }: CustomerUploadFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const state = useCustomerUploadOrder(shop.slug, transport);
  const { createdOrder, phase, bannerTone, bannerMessage, transferSummary: summary } = state;

  if (createdOrder) {
    return (
      <OrderConfirmationView
        shopName={shop.name}
        order={createdOrder}
        onSendMore={state.resetOrder}
      />
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const res = await state.submitOrder();
    if (!res.valid) uiState.focusFormFieldByError(formRef.current, res.firstErrorField);
  }

  return (
    <Panel className="flex flex-col gap-3.5">
      <div className="border-b border-[var(--color-border-subtle)] pb-2.5">
        <h1 className="text-lg font-semibold tracking-tight text-[var(--color-text-primary)] sm:text-xl">
          {shop.name}
        </h1>
        <p className="mt-0.5 text-xs text-[var(--color-text-secondary)] sm:text-sm">
          Send PDFs or photos to print
        </p>
      </div>
      {!shop.isActive ? (
        <StatusBanner
          tone="info"
          message="This storefront is currently paused by the shop owner. Please check with the counter."
        />
      ) : (
        <form ref={formRef} noValidate onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          <FormField
            id="customer-name"
            name="customerName"
            label="Your name"
            required
            autoComplete="name"
            enterKeyHint="next"
            maxLength={80}
            placeholder="e.g. Kalyan"
            value={state.form.customerName}
            disabled={state.isBusy}
            error={state.fieldErrors['customerName'] ?? null}
            onChange={(e) => state.updateField('customerName', e.target.value)}
          />
          <FileDropzone
            disabled={state.isBusy}
            error={state.fieldErrors['files'] ?? null}
            onFilesSelected={state.addFiles}
          />
          <SelectedFileList
            items={state.files}
            disabled={state.isBusy}
            onRemove={state.removeFile}
          />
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
            onChange={(e) =>
              state.updateField('expiryHours', parseExpiryHoursValue(e.target.value))
            }
          />
          <DownloadConsentControl
            mode="checkbox"
            authorized={state.form.downloadAuthorized}
            disabled={state.isBusy}
            onChange={(checked) => state.updateField('downloadAuthorized', checked)}
          />
          <CustomerUploadNotice />
          {bannerMessage && <StatusBanner tone={bannerTone} message={bannerMessage} />}
          <StickyActionFooter
            header={
              phase === 'uploading' ? (
                <TransferProgressBar
                  label="Overall upload progress"
                  detailText={`Uploading ${summary.activeStep} of ${summary.totalFiles}`}
                  valuePercent={summary.percent}
                  onCancel={state.cancelSubmission}
                />
              ) : undefined
            }
            summary={uiState.formatFooterSelectionSummary(summary)}
            liveAnnouncement={uiState.getPhaseAnnouncement(phase, summary)}
          >
            <Button type="submit" variant="primary" disabled={state.isBusy} className="w-full">
              {uiState.getCustomerUploadCtaLabel(phase, summary)}
            </Button>
          </StickyActionFooter>
        </form>
      )}
    </Panel>
  );
}
