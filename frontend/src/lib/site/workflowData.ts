export interface WorkflowStep {
  number: number;
  title: string;
  description: string;
  statusLabel: 'Live now' | 'Upcoming';
  detail: string;
}

export interface PrivacyControlItem {
  title: string;
  description: string;
  status: 'Implemented' | 'Planned with uploads';
}

export const WORKFLOW_STEPS: readonly WorkflowStep[] = [
  {
    number: 1,
    title: 'Scan the shop QR code',
    description:
      'Customers scan the counter QR poster on their phone browser to open the shop’s verified PrintDesk page with no login required.',
    statusLabel: 'Live now',
    detail:
      'Every registered shop gets a permanent /s/shop-slug QR code ready for PNG or SVG printing.',
  },
  {
    number: 2,
    title: 'Share documents or photos',
    description:
      'Select PDFs or photos, add printing instructions like copies or color preferences, and pick when files expire.',
    statusLabel: 'Upcoming',
    detail: 'Supports multi-file upload queues and unguessable customer order tracking links.',
  },
  {
    number: 3,
    title: 'Prepare and arrange files',
    description:
      'Operators preview PDF pages, crop or enhance images, and arrange passport or multi-photo sheets directly in the browser.',
    statusLabel: 'Upcoming',
    detail: 'Non-destructive layouts save instructions separately while keeping originals intact.',
  },
  {
    number: 4,
    title: 'Print and collect',
    description:
      'Print originals, selected pages, or complete photo layouts through existing USB or network printers and mark orders Ready for Pickup.',
    statusLabel: 'Upcoming',
    detail: 'Works through standard browser print preview with zero custom desktop drivers.',
  },
  {
    number: 5,
    title: 'Automatically remove expired files',
    description:
      'Once the immutable expiry timer passes, access and printing lock automatically and background cleanup deletes stored assets.',
    statusLabel: 'Upcoming',
    detail: 'Backed by verification before cleanup completion and clear local-save disclosures.',
  },
] as const;

export const PRIVACY_CONTROLS: readonly PrivacyControlItem[] = [
  {
    title: 'Server-verified shop isolation',
    description:
      'Only authenticated owners and operators belonging to a specific shop can access that shop workspace.',
    status: 'Implemented',
  },
  {
    title: 'Private asset delivery design',
    description:
      'Customer uploads use authenticated server-authorized streaming rather than public shared URLs.',
    status: 'Planned with uploads',
  },
  {
    title: 'Customer-controlled expiry & cleanup',
    description:
      'Each order carries an immutable expiry timestamp defaulting to 24 hours; editing or printing never resets it.',
    status: 'Planned with uploads',
  },
  {
    title: 'Honest local-copy limitation',
    description:
      'Remote auto-expiry deletes PrintDesk server copies and derived previews, while files already downloaded or printed locally on a counter PC remain outside remote deletion.',
    status: 'Planned with uploads',
  },
] as const;
