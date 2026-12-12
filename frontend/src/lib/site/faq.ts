import {
  DEFAULT_FILE_EXPIRY_HOURS,
  OTP_POLICY,
  TARGET_V1_FILE_EXTENSIONS,
} from '@printdesk/contracts';
import type { FaqJsonLdItem } from '../seo/jsonLd';

export interface FaqEntry extends FaqJsonLdItem {
  id: string;
  category: 'General' | 'Customers' | 'Shop Owners' | 'Privacy';
  featuredOnHome?: boolean;
}

const IMAGE_FORMAT_LIST = TARGET_V1_FILE_EXTENSIONS.filter((ext) => ext !== 'pdf')
  .map((ext) => ext.toUpperCase())
  .join(', ');

/**
 * Authoritative Answer Engine Optimization (AEO) FAQ content shared by / and /faq.
 * Answers strictly match implemented features vs verified V1 product plans.
 */
export const FAQ_ENTRIES: readonly FaqEntry[] = [
  {
    id: 'what-is-printdesk',
    category: 'General',
    featuredOnHome: true,
    question: 'What is PrintDesk?',
    answer:
      'PrintDesk is a browser-based printing management software platform for print shops, photocopy centers, and photo studios. It gives each shop a permanent QR storefront link, OTP-secured operator workspace, and upcoming browser tools for receiving, preparing, and printing customer files without desktop software installs.',
  },
  {
    id: 'how-printdesk-works',
    category: 'General',
    featuredOnHome: true,
    question: 'How does PrintDesk work?',
    answer:
      'Shop owners register online, create their shop slug, and download a counter QR code today. Customers scan the QR code on their phone to open the shop page cleanly; file uploads, browser PDF and photo preparation, direct printing, and automatic file expiry complete the full 5-step workflow as upcoming modules launch.',
  },
  {
    id: 'register-shop',
    category: 'Shop Owners',
    featuredOnHome: true,
    question: 'How do I register my print shop?',
    answer: `Go to Register Free, enter your work email to receive a ${OTP_POLICY.length}-digit verification code, verify the code, and enter your shop name to generate your permanent QR link and dashboard immediately.`,
  },
  {
    id: 'share-files',
    category: 'Customers',
    featuredOnHome: true,
    question: 'How can customers share files with a print shop?',
    answer:
      'Customers scan the shop counter QR code or open its /s/shop-slug link in their mobile browser. Shop identification at /s/shop-slug is live today, and direct multi-file PDF and photo uploads with printing instructions are part of the next release.',
  },
  {
    id: 'customer-no-account',
    category: 'Customers',
    featuredOnHome: true,
    question: 'Can customers use PrintDesk without registration?',
    answer:
      'Yes. PrintDesk does not require customer accounts or passwords. Only shop owners and shop operators sign in with email OTP to manage shop settings and orders.',
  },
  {
    id: 'qr-printing',
    category: 'Customers',
    question: 'How does QR-based printing work?',
    answer:
      'Each registered shop receives an immutable counter URL (/s/shop-slug) and downloadable PNG/SVG QR posters. Even if the shop display name changes later, the printed QR link stays valid so counter standees never need reprinting.',
  },
  {
    id: 'supported-formats',
    category: 'Customers',
    question: 'Which file formats does PrintDesk support?',
    answer: `V1 targets PDF documents and ${IMAGE_FORMAT_LIST} image formats (enabled strictly after file verification). Editable office documents like DOCX/XLSX, raw camera files, PSD/CDR files, and archives are intentionally excluded for security and print consistency.`,
  },
  {
    id: 'multi-shop',
    category: 'Shop Owners',
    question: 'Can I manage multiple print shops?',
    answer:
      'Yes. Shop owners can register multiple shop branches under one verified email account and switch the active shop workspace directly from the dashboard.',
  },
  {
    id: 'add-operators',
    category: 'Shop Owners',
    question: 'Can I add employees to my shop?',
    answer:
      'Yes. Shop owners can invite staff as Operators or co-Owners by email. Operators can view the active workspace and QR code, while shop settings and team membership controls remain restricted to Owners.',
  },
  {
    id: 'passport-photo',
    category: 'Shop Owners',
    question: 'How does passport photo printing work?',
    answer:
      'The planned Photo Editor and Print Engine will provide non-destructive cropping, optional local face centering, standard passport size presets, and automatic multi-copy page arrangement with cutting guides inside the browser without altering facial identity.',
  },
  {
    id: 'document-privacy',
    category: 'Privacy',
    featuredOnHome: true,
    question: 'How does document privacy work?',
    answer:
      'Shop management enforces server-side membership checks, CSRF protection, and strict shop isolation today. For uploaded customer files, PrintDesk is designed around private authenticated storage, malware scanning before staff access, and shop-scoped delivery.',
  },
  {
    id: 'when-deleted',
    category: 'Privacy',
    featuredOnHome: true,
    question: 'When are uploaded files deleted?',
    answer: `Customer uploads will default to a ${DEFAULT_FILE_EXPIRY_HOURS}-hour expiry timer with automatic cleanup of originals, previews, and generated layouts at expiry. Files already printed or explicitly saved locally by an operator are outside remote cleanup control.`,
  },
  {
    id: 'track-orders',
    category: 'Customers',
    question: 'How can customers track their orders?',
    answer:
      'In the upcoming order workflow, each customer upload receives a unique order number and an unguessable tracking link showing live Received, In Progress, Ready for Pickup, and Collected status.',
  },
  {
    id: 'no-software',
    category: 'General',
    featuredOnHome: true,
    question: 'Does PrintDesk require additional software?',
    answer:
      'No desktop application, custom printer driver, or mobile app install is required. PrintDesk runs in modern web browsers and prints using the USB or network printers already installed on the shop computer.',
  },
] as const;

export const HOME_FAQ_ENTRIES: readonly FaqEntry[] = FAQ_ENTRIES.filter(
  (entry) => entry.featuredOnHome,
);
