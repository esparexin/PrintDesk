'use client';

import { useRef, type FormEvent } from 'react';
import type { PublicShopDto } from '@printdesk/contracts';
import { EXPIRY_SELECT_OPTIONS, parseExpiryHoursValue } from '../../lib/orderFormatting';
import {
  useCustomerUploadOrder,
  type CustomerOrderPhase,
  type PresignedUploadTransport,
} from '../../hooks/useCustomerUploadOrder';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';
import { Panel } from '../ui/Panel';
import { SelectField } from '../ui/SelectField';
import { StatusBanner } from '../ui/StatusBanner';
import { TextareaField } from '../ui/TextareaField';
import { FileDropzone } from './FileDropzone';
import { OrderConfirmationView } from './OrderConfirmationView';
import { SelectedFileList } from './SelectedFileList';

export interface CustomerUploadFormProps {
  shop: PublicShopDto;
  transport?: PresignedUploadTransport;
}

function getSubmitLabel(phase: CustomerOrderPhase): string {
  if (phase === 'initializing') return 'Preparing secure upload...';
  if (phase === 'uploading') return 'Uploading files...';
  if (phase === 'creating_order') return 'Sending print request...';
  if (phase === 'partial_failure') return 'Retry failed uploads';
  return 'Send to Print Shop';
}

/**
 * Single-screen mobile-first customer print upload form with inline recovery and zero login friction.
 */
export function CustomerUploadForm({ shop, transport }: CustomerUploadFormProps) {
  const nameRef = useRef<HTMLInputElement>(null);
  const filesBtnRef = useRef<HTMLButtonElement>(null);
  const state = useCustomerUploadOrder(shop.slug, transport);

  if (state.createdOrder) {
    return (
      <OrderConfirmationView
        shopName={shop.name}
        order={state.createdOrder}
        onSendMore={state.resetOrder}
      />
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const res = await state.submitOrder();
    if (!res.valid) {
      if (res.firstErrorField === 'customerName') nameRef.current?.focus();
      else filesBtnRef.current?.focus();
    }
  }

  return (
    <Panel className="flex flex-col gap-4">
      <div className="border-b border-[var(--color-border-subtle)] pb-3">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--color-text-primary)]">
          {shop.name}
        </h1>
        <p className="mt-0.5 text-sm text-[var(--color-text-secondary)]">
          Share PDFs or photos to print. No account needed.
        </p>
      </div>

      {!shop.isActive ? (
        <StatusBanner
          tone="info"
          message="This storefront is currently paused by the shop owner. Please check with the counter."
        />
      ) : (
        <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
          <FormField
            ref={nameRef}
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
            onChange={(event) => state.updateField('customerName', event.target.value)}
          />

          <FileDropzone
            triggerRef={filesBtnRef}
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
            onChange={(event) => state.updateField('printInstructions', event.target.value)}
          />

          <SelectField
            id="expiry-hours"
            name="expiryHours"
            label="Delete files after"
            disabled={state.isBusy}
            value={String(state.form.expiryHours)}
            options={EXPIRY_SELECT_OPTIONS}
            onChange={(event) =>
              state.updateField('expiryHours', parseExpiryHoursValue(event.target.value))
            }
          />

          {state.bannerMessage && (
            <StatusBanner
              tone={state.phase === 'idle' ? 'info' : 'error'}
              message={state.bannerMessage}
            />
          )}

          <Button type="submit" variant="primary" disabled={state.isBusy} className="w-full">
            {getSubmitLabel(state.phase)}
          </Button>
        </form>
      )}
    </Panel>
  );
}
