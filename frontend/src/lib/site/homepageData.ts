import {
  DEFAULT_FILE_EXPIRY_HOURS,
  FILE_EXPIRY_HOURS_OPTIONS,
  FILE_UPLOAD_POLICY,
} from '@printdesk/contracts';
import type { TabOption } from '../../components/ui/TabList';

export type BenefitIconKey =
  'no-whatsapp' | 'qr-upload' | 'live-queue' | 'pdf-photo' | 'controlled-downloads' | 'auto-expiry';

export interface WhyPrintDeskItem {
  id: BenefitIconKey;
  title: string;
  description: string;
  tone: 'accent' | 'success';
}

export interface InteractiveWorkflowStep {
  id: number;
  title: string;
  description: string;
  uiTitle: string;
}

export type WorkspaceTabKey = 'qr' | 'queue' | 'print' | 'editor';

export interface WorkspacePreviewItem {
  key: WorkspaceTabKey;
  label: string;
  title: string;
  description: string;
}

const MIN_EXPIRY = FILE_EXPIRY_HOURS_OPTIONS[0];
const MAX_EXPIRY = FILE_EXPIRY_HOURS_OPTIONS[FILE_EXPIRY_HOURS_OPTIONS.length - 1];

export const WHY_PRINTDESK_ITEMS: readonly WhyPrintDeskItem[] = [
  {
    id: 'no-whatsapp',
    title: 'No WhatsApp clutter',
    description: 'No sharing shop numbers or scrolling personal chats.',
    tone: 'accent',
  },
  {
    id: 'qr-upload',
    title: 'Simple QR upload',
    description: `Send up to ${FILE_UPLOAD_POLICY.maxFilesPerOrder} PDFs or photos in browser—no app needed.`,
    tone: 'accent',
  },
  {
    id: 'live-queue',
    title: 'Live counter queue',
    description: 'Orders arrive cleanly with customer name and notes.',
    tone: 'accent',
  },
  {
    id: 'pdf-photo',
    title: 'PDF & passport prep',
    description: 'Print crisp PDFs or align 300 DPI photo sheets.',
    tone: 'accent',
  },
  {
    id: 'controlled-downloads',
    title: 'Controlled downloads',
    description: 'Downloads stay off unless the customer permits them.',
    tone: 'success',
  },
  {
    id: 'auto-expiry',
    title: 'Auto-expiry safety',
    description: `Files lock and delete automatically in ${MIN_EXPIRY}h to ${MAX_EXPIRY}h.`,
    tone: 'success',
  },
] as const;

export const INTERACTIVE_WORKFLOW_STEPS: readonly InteractiveWorkflowStep[] = [
  {
    id: 1,
    title: '1. Scan shop QR',
    description:
      'Customer scans your counter standee QR to open your verified shop link in their mobile browser.',
    uiTitle: 'Mobile Browser — /s/sai-xerox',
  },
  {
    id: 2,
    title: '2. Enter name',
    description: 'Customer enters their name so counter staff can identify the order immediately.',
    uiTitle: 'Step 1 — Customer Entry',
  },
  {
    id: 3,
    title: '3. Select & upload files',
    description: `Pick PDFs or photos (up to ${FILE_UPLOAD_POLICY.maxFilesPerOrder} files), add instructions, and choose expiry (${MIN_EXPIRY}h–${MAX_EXPIRY}h).`,
    uiTitle: 'Step 2 — Direct Secure Upload',
  },
  {
    id: 4,
    title: '4. Order confirmed',
    description: 'Customer sees verified confirmation plus a private order tracking link.',
    uiTitle: 'Confirmation',
  },
  {
    id: 5,
    title: '5. Operator receives live',
    description:
      'Order arrives automatically in the Received queue on the counter PC without refreshing.',
    uiTitle: 'Operator Dashboard — /dashboard',
  },
  {
    id: 6,
    title: '6. Print PDF or edit photo sheet',
    description:
      'Launch native browser printing for PDFs, or align 300 DPI passport sheets in the Photo Editor.',
    uiTitle: 'Counter Output',
  },
] as const;

export const WORKSPACE_TAB_OPTIONS: readonly TabOption<WorkspaceTabKey>[] = [
  { value: 'qr', label: 'QR Upload' },
  { value: 'queue', label: 'Live Queue' },
  { value: 'print', label: 'PDF Print' },
  { value: 'editor', label: 'Photo Editor' },
] as const;

export const WORKSPACE_PREVIEW_ITEMS: Record<WorkspaceTabKey, WorkspacePreviewItem> = {
  qr: {
    key: 'qr',
    label: 'QR Upload',
    title: 'Customer QR Storefront (/s/[shopSlug])',
    description: `Single-column mobile upload page: shop identity, name field, real byte progress, ${DEFAULT_FILE_EXPIRY_HOURS}h default expiry, and opt-in download consent.`,
  },
  queue: {
    key: 'queue',
    label: 'Live Queue',
    title: 'Operator Print Queue (/dashboard)',
    description:
      'Orders stream live into the Received queue. Operators search by order number or customer name, inspect instructions, and trigger actions per file.',
  },
  print: {
    key: 'print',
    label: 'PDF Print',
    title: 'Native PDF & Image Printing',
    description:
      'Preserves original PDF clarity through browser native print controls—supporting copies, page ranges, scaling, and duplex without watermarks.',
  },
  editor: {
    key: 'editor',
    label: 'Photo Editor',
    title: 'Lazy-Loaded Photo & Passport Sheet Editor',
    description:
      'Loads strictly on demand. Supports 9-point crop, perspective tilt, background removal, local MediaPipe face centering, and 300 DPI sheets with cut guides.',
  },
};
