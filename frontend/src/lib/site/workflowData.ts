export interface WorkflowStep {
  number: number;
  title: string;
  description: string;
  statusLabel: 'Shop setup' | 'Counter workflow';
  detail: string;
}

export interface PrivacyControlItem {
  title: string;
  description: string;
  status: 'Core architecture' | 'Built-in protection';
}

export const WORKFLOW_STEPS: readonly WorkflowStep[] = [
  {
    number: 1,
    title: 'Scan the shop QR code',
    description:
      'Customers scan your counter QR poster with their phone camera to open your verified shop page directly in their mobile browser.',
    statusLabel: 'Shop setup',
    detail:
      'Every registered shop receives a permanent counter QR link that stays valid even if you rename your shop.',
  },
  {
    number: 2,
    title: 'Share documents or photos',
    description:
      'Pick PDFs or photos from the phone, note copies or print instructions, and choose how long the files remain available.',
    statusLabel: 'Counter workflow',
    detail: 'Supports multi-file sharing and private customer pickup tracking links.',
  },
  {
    number: 3,
    title: 'Prepare and arrange files',
    description:
      'Preview original PDFs as sent, or refine customer photos with freeform cropping, color fixes, background replacement, and passport sheet layout tools.',
    statusLabel: 'Counter workflow',
    detail:
      'PDF quality stays untouched; photo edits keep originals intact alongside saved print layouts.',
  },
  {
    number: 4,
    title: 'Print and collect',
    description:
      'Print PDFs or prepared photo sheets using native browser controls for printer choice, copies, page ranges, pages per sheet, scaling, and duplex.',
    statusLabel: 'Counter workflow',
    detail: 'Works with USB and network printers already connected to the shop computer.',
  },
  {
    number: 5,
    title: 'Automatically remove expired files',
    description:
      'Once the customer’s expiry time arrives, new viewing and printing lock automatically and stored copies are removed.',
    statusLabel: 'Counter workflow',
    detail:
      'Files already saved or printed locally on a counter computer remain outside remote cleanup.',
  },
] as const;

export const PRIVACY_CONTROLS: readonly PrivacyControlItem[] = [
  {
    title: 'Shop-only workspace access',
    description:
      'Shop teams see only their own shop workspace and members based on permissions assigned by the shop owner.',
    status: 'Core architecture',
  },
  {
    title: 'Private document sharing',
    description:
      'Uploaded files stay inside authorized shop handling instead of being exposed through open public download links.',
    status: 'Built-in protection',
  },
  {
    title: 'Customer-controlled expiry & cleanup',
    description:
      'Orders carry a fixed expiry timestamp defaulting to 24 hours, removing originals, previews, and saved photo layouts when expired.',
    status: 'Built-in protection',
  },
  {
    title: 'Clear disclosure on local copies',
    description:
      'Automatic cleanup removes stored online copies after expiry, whereas files explicitly printed or saved on a counter computer remain locally controlled.',
    status: 'Built-in protection',
  },
] as const;
