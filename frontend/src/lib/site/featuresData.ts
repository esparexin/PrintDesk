export interface FeatureItem {
  title: string;
  description: string;
}

export interface FeatureCategory {
  id: string;
  title: string;
  availability: 'available' | 'upcoming';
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
    title: 'Shop & QR Management',
    availability: 'available',
    summary: 'Active today for shop owners and staff.',
    items: [
      {
        title: 'Email OTP authentication',
        description: 'Passwordless 6-digit email sign-in with single-use codes and 7-day sessions.',
      },
      {
        title: 'Self-service shop registration',
        description: 'Set up a shop name and custom or auto-generated permanent slug in minutes.',
      },
      {
        title: 'Permanent counter QR posters',
        description:
          'Generate and download print-ready PNG and SVG QR codes offline in your browser.',
      },
      {
        title: 'Operator role management',
        description: 'Add staff as Operators or co-Owners with server-verified shop isolation.',
      },
      {
        title: 'Multi-shop access',
        description:
          'Manage multiple print branches from one account and switch workspaces quickly.',
      },
      {
        title: 'Verified shop storefronts',
        description:
          'Public /s/shop-slug pages confirm active shop identity without requiring customer logins.',
      },
    ],
  },
  {
    id: 'customer-experience',
    title: 'Customer Sharing & Tracking',
    availability: 'upcoming',
    summary: 'Planned in upcoming storefront and order releases.',
    items: [
      {
        title: 'QR-based document & photo upload',
        description: 'Send multiple PDFs and images straight from a phone camera or gallery.',
      },
      {
        title: 'Print instructions',
        description: 'Let customers note copy counts, color vs black-and-white, and paper notes.',
      },
      {
        title: 'Customer-controlled file expiry',
        description: 'Select expiry windows defaulting to 24 hours from upload completion.',
      },
      {
        title: 'Private order tracking link',
        description: 'Follow live pickup status without sharing personal phone numbers in a group.',
      },
    ],
  },
  {
    id: 'printing',
    title: 'Browser-Based Printing',
    availability: 'upcoming',
    summary: 'Planned direct printing through existing OS printer drivers.',
    items: [
      {
        title: 'PDF and photo printing',
        description:
          'Print original uploaded documents or prepared layouts straight from Chrome or Edge.',
      },
      {
        title: 'Selected page & multi-copy output',
        description: 'Choose specific PDF pages, copy counts, and physical sheet sizes cleanly.',
      },
      {
        title: 'USB and network printer support',
        description: 'Works through installed printer drivers with zero custom desktop software.',
      },
    ],
  },
  {
    id: 'photo-editing',
    title: 'Photo & PDF Preparation',
    availability: 'upcoming',
    summary: 'Planned browser-only editing preserving original files.',
    items: [
      {
        title: 'Non-destructive crop, resize & rotate',
        description: 'Adjust photos and PDF page orientation without overwriting originals.',
      },
      {
        title: 'Passport photo sheet maker',
        description: 'Presets in mm, cm, and inches with automatic face centering and cut guides.',
      },
      {
        title: 'Multi-photo page arrangement',
        description: 'Fill sheets automatically across multiple copies or mixed photo layouts.',
      },
      {
        title: 'PDF merge, split & crop',
        description:
          'Reorder, duplicate, delete, or combine PDF pages and photos into printable sets.',
      },
    ],
  },
  {
    id: 'privacy',
    title: 'Privacy & Auto-Expiry Controls',
    availability: 'upcoming',
    summary: 'Shop isolation is live; automated file lifecycle launches with uploads.',
    items: [
      {
        title: 'Authenticated private file delivery',
        description: 'Server-authorized streaming with no public document links.',
      },
      {
        title: 'Shop-level isolation',
        description: 'Shop owners and operators can access only orders belonging to their shop.',
      },
      {
        title: 'Automatic expired file cleanup',
        description: 'Remove originals, previews, and saved layouts after the expiry timestamp.',
      },
    ],
  },
] as const;

export const BENEFIT_GROUPS: readonly BenefitGroup[] = [
  {
    role: 'Print shop owners',
    summary: 'Keep branches organized without per-counter WhatsApp chaos.',
    points: [
      'One dashboard to manage multiple counters, staff roles, and QR standees.',
      'Permanent QR URLs remain unchanged even if you rename your shop.',
    ],
  },
  {
    role: 'Shop operators & photocopy centers',
    summary: 'Handle customer walk-ins cleanly from a single browser window.',
    points: [
      'No need to pair personal chat apps on counter PCs just to receive files.',
      'Consistent shop access scoped by owner permissions.',
    ],
  },
  {
    role: 'Photo studios',
    summary: 'Designed for quick passport prints and custom photo sheets.',
    points: [
      'Upcoming browser-based passport sizing, copy filling, and cutting guides.',
      'Keep original customer photos untouched alongside editable print layouts.',
    ],
  },
  {
    role: 'Customers',
    summary: 'Share documents at the counter without installing apps or creating accounts.',
    points: [
      'Scan the counter QR code to open the verified shop page on mobile.',
      'Upcoming expiry controls keep shared documents temporary.',
    ],
  },
] as const;
