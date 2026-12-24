'use client';

import { useState } from 'react';
import type { PublicShopDto } from '@printdesk/contracts';
import {
  useCustomerUploadOrder,
  type PresignedUploadTransport,
} from '../../hooks/useCustomerUploadOrder';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';
import { Panel } from '../ui/Panel';
import { StatusBanner } from '../ui/StatusBanner';
import { CustomerUploadDialog } from './CustomerUploadDialog';
import { FileDropzone } from './FileDropzone';

export interface CustomerUploadFormProps {
  shop: PublicShopDto;
  transport?: PresignedUploadTransport;
}

/**
 * Step 1 customer entry screen: name input and prominent file picker opening Step 2 immediately.
 */
export function CustomerUploadForm({ shop, transport }: CustomerUploadFormProps) {
  const state = useCustomerUploadOrder(shop.slug, transport);
  const [dialogOpen, setDialogOpen] = useState(false);

  function handleStep1FilesSelected(picked: File[]) {
    const addedCount = state.addFiles(picked);
    if (addedCount > 0) setDialogOpen(true);
  }

  function handleDone() {
    state.resetOrder();
    setDialogOpen(false);
  }

  return (
    <>
      <Panel className="flex flex-col gap-4">
        <h1 className="sr-only">Send files to {shop.name}</h1>
        {!shop.isActive ? (
          <StatusBanner
            tone="info"
            message="This storefront is currently paused by the shop owner. Please check with the counter."
          />
        ) : (
          <div className="flex flex-col gap-4">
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
              onFilesSelected={handleStep1FilesSelected}
            />
            {state.files.length > 0 && !dialogOpen && (
              <Button variant="secondary" onClick={() => setDialogOpen(true)} className="w-full">
                Continue with {state.files.length} {state.files.length === 1 ? 'file' : 'files'}
              </Button>
            )}
            {state.bannerMessage && !dialogOpen && (
              <StatusBanner tone={state.bannerTone} message={state.bannerMessage} />
            )}
          </div>
        )}
      </Panel>
      <CustomerUploadDialog
        open={dialogOpen || Boolean(state.createdOrder)}
        shopName={shop.name}
        state={state}
        onClose={() => setDialogOpen(false)}
        onDone={handleDone}
      />
    </>
  );
}
