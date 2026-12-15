export interface FeatureItem {
  title: string;
  description: string;
}

export interface FeatureCategory {
  id: string;
  title: string;
  availability: 'core' | 'workflow';
  summary: string;
  items: readonly FeatureItem[];
}

export interface BenefitGroup {
  role: string;
  summary: string;
  points: readonly string[];
}

export const FEATURE_CATEGORIES: readonly FeatureCategory[] = [
  {
    id: 'shop-management',
    title: 'Shop & Counter QR Management',
    availability: 'core',
    summary: 'Included in the core software foundation for shop accounts and counter QR links.',
    items: [
      {
        title: 'Passwordless email sign-in',
        description:
          'Sign in with a 6-digit verification code sent by email without remembering passwords.',
      },
      {
        title: 'Self-service shop registration',
        description: 'Set up your shop name and custom counter link quickly from one screen.',
      },
      {
        title: 'Permanent counter QR posters',
        description: 'Generate and download print-ready QR posters for counter standees and desks.',
      },
      {
        title: 'Staff and owner access',
        description:
          'Invite employees as Operators via 24-hour email links with owner-controlled settings.',
      },
      {
        title: 'Role-scoped counter switching',
        description:
          'Each account can own one shop in V1 while Operators with multiple shop invites switch counters easily.',
      },
      {
        title: 'Verified customer shop page',
        description:
          'Customers see your shop name immediately after scanning with no account required.',
      },
    ],
  },
  {
    id: 'customer-experience',
    title: 'Customer Sharing & Order Tracking',
    availability: 'workflow',
    summary: 'Mobile-first storefront workflows for quick document and photo sharing.',
    items: [
      {
        title: 'QR-based document & photo upload',
        description: 'Send multiple PDFs and images straight from a phone browser at the counter.',
      },
      {
        title: 'Print instructions',
        description:
          'Share copy counts, color choices, and paper instructions clearly with each order.',
      },
      {
        title: 'Customer-controlled file expiry',
        description: 'Choose when shared files expire, defaulting to 24 hours after upload.',
      },
      {
        title: 'Private order tracking link',
        description:
          'Check Received, In Progress, Ready for Pickup, and Collected updates privately.',
      },
    ],
  },
  {
    id: 'printing',
    title: 'Standard PDF Preview & Native Printing',
    availability: 'workflow',
    summary: 'Preserve original PDF quality with native browser print controls.',
    items: [
      {
        title: 'Clear PDF preview',
        description:
          'Inspect customer PDFs without losing original layout, fonts, or print clarity.',
      },
      {
        title: 'Native print options',
        description:
          'Choose printer, copies, page ranges, pages per sheet, scaling, orientation, and duplex.',
      },
      {
        title: 'Existing USB & network printers',
        description:
          'Print directly through your computer’s installed printer drivers with no extra app.',
      },
    ],
  },
  {
    id: 'photo-editing',
    title: 'Advanced Photo Editing & Passport Sheets',
    availability: 'workflow',
    summary: 'Focused contextual controls for professional photo prep while preserving originals.',
    items: [
      {
        title: 'Nine-point unrestricted crop & perspective',
        description:
          'Drag edges and corners freely with an unlocked aspect ratio, resize, rotate, flip, and fix perspective.',
      },
      {
        title: 'Auto Enhance, color, sharpen & noise cleanup',
        description:
          'Tune brightness, contrast, saturation, sharpening, and noise reduction, plus background removal or replacement.',
      },
      {
        title: 'Local face detection & passport sheets',
        description:
          'Center faces cleanly without altering facial features, fill sheets automatically, add cut guides, and print exact sizes.',
      },
      {
        title: 'Batch editing, undo/redo & saved layouts',
        description:
          'Copy, paste, duplicate, multi-select photos, and save reusable sheet layouts cleanly.',
      },
    ],
  },
  {
    id: 'privacy',
    title: 'Privacy & Auto-Expiry Controls',
    availability: 'workflow',
    summary: 'Built for private counter sharing and automatic file cleanup.',
    items: [
      {
        title: 'Private file handling',
        description:
          'Keep customer uploads private inside the authorized shop workspace without public links.',
      },
      {
        title: 'Shop-level isolation',
        description:
          'Ensure each shop can open only orders submitted through its own counter link.',
      },
      {
        title: 'Automatic expired file cleanup',
        description:
          'Delete uploaded originals, previews, and saved photo layouts once expiry passes.',
      },
    ],
  },
] as const;

export const BENEFIT_GROUPS: readonly BenefitGroup[] = [
  {
    role: 'Print shop owners',
    summary: 'Keep every counter organized without mixing personal chat apps on shop PCs.',
    points: [
      'Manage multiple branches, staff permissions, and counter QR links from one place.',
      'Keep printed QR posters permanent even if your shop display name changes later.',
    ],
  },
  {
    role: 'Shop operators & photocopy centers',
    summary: 'Handle customer PDFs and walk-in print requests from a single browser workspace.',
    points: [
      'Print original PDFs straight through your familiar system print dialog with duplex and range support.',
      'Spend less time renaming files or scrolling through personal phone messages.',
    ],
  },
  {
    role: 'Photo studios',
    summary: 'Prepare passport sheets and custom photo prints without heavy desktop tools.',
    points: [
      'Nine-point crop, perspective fix, background replacement, and passport alignment tools.',
      'Automatic sheet arrangement with cutting guides and accurate physical-size printing.',
    ],
  },
  {
    role: 'Customers',
    summary: 'Share documents cleanly at the print counter with zero app installs or sign-ups.',
    points: [
      'Scan the counter QR code to confirm the right shop right in your mobile browser.',
      'Customer-selected expiry timers keep uploaded files temporary after printing.',
    ],
  },
] as const;
