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
 * Authoritative AEO/GEO FAQ content shared by / and /faq in clear, customer-friendly English.
 */
export const FAQ_ENTRIES: readonly FaqEntry[] = [
  {
    id: 'what-is-printdesk',
    category: 'General',
    featuredOnHome: true,
    question: 'What is PrintDesk?',
    answer:
      'PrintDesk is browser-based printing software for local print shops, photocopy centers, and photo studios. It combines permanent shop QR counter links, team management, standard PDF printing, and advanced photo layout preparation without desktop software installs.',
  },
  {
    id: 'how-printdesk-works',
    category: 'General',
    featuredOnHome: true,
    question: 'How does PrintDesk work?',
    answer:
      'Shop owners register their shop, add team members, and display a permanent counter QR poster. Customers scan the QR code to share PDFs and photos; operators print original PDFs with native browser print controls or prepare custom photo and passport sheets, and expired files are removed automatically.',
  },
  {
    id: 'register-shop',
    category: 'Shop Owners',
    featuredOnHome: true,
    question: 'How do I register my print shop?',
    answer: `Open Register Free, enter your work email to receive a ${OTP_POLICY.length}-digit verification code, confirm the code, and enter your shop name to set up your shop workspace and printable QR code.`,
  },
  {
    id: 'share-files',
    category: 'Customers',
    featuredOnHome: true,
    question: 'How can customers share files with a print shop?',
    answer:
      'Customers scan the shop’s counter QR code or open its shop link in their mobile browser. Once verified on the shop screen, upcoming upload tools let customers attach multiple PDFs and images with printing instructions.',
  },
  {
    id: 'customer-no-account',
    category: 'Customers',
    featuredOnHome: true,
    question: 'Can customers use PrintDesk without registration?',
    answer:
      'Yes. Customers never need to sign up or create a password. Only shop owners and operators sign in with their email verification code to run the counter workspace.',
  },
  {
    id: 'qr-printing',
    category: 'Customers',
    question: 'How does QR-based printing work?',
    answer:
      'Each registered shop gets a permanent QR link and downloadable QR poster. Even if you rename your shop later, your printed counter standees keep working without needing a reprint.',
  },
  {
    id: 'supported-formats',
    category: 'Customers',
    question: 'Which file formats does PrintDesk support?',
    answer: `PrintDesk is built for PDF documents and popular photo formats including ${IMAGE_FORMAT_LIST}. Office documents (like Word or Excel), raw camera files, PSD/CDR design files, archives, and executable files are excluded to keep printing reliable.`,
  },
  {
    id: 'pdf-printing-vs-editing',
    category: 'Shop Owners',
    featuredOnHome: true,
    question: 'Does PrintDesk edit PDFs or preserve original PDF quality?',
    answer:
      'PrintDesk preserves original PDF quality and uses standard browser preview and native print controls—supporting printer selection, copies, page ranges, pages per sheet, scaling, orientation, and duplex printing. There is no PDF editing or page-merging tool; dedicated advanced editing tools are built specifically for photos and image sheets.',
  },
  {
    id: 'multi-shop',
    category: 'Shop Owners',
    question: 'Can I manage multiple print shops?',
    answer:
      'Yes. Shop owners can add multiple shop branches under one verified email account and switch between active shop workspaces from the dashboard.',
  },
  {
    id: 'add-operators',
    category: 'Shop Owners',
    question: 'Can I add employees to my shop?',
    answer:
      'Yes. Owners can grant shop access to employees as Operators or co-Owners using their email addresses, while keeping shop settings and team controls restricted to Owners.',
  },
  {
    id: 'passport-photo',
    category: 'Shop Owners',
    question: 'How does passport photo and image editing work?',
    answer:
      'Planned photo tools include nine-point unrestricted freeform cropping, perspective correction, color adjustments, sharpening, noise reduction, background removal or replacement, local face detection for passport centering, batch copies, cutting guides, and reusable photo layouts printed at exact physical sizes.',
  },
  {
    id: 'document-privacy',
    category: 'Privacy',
    featuredOnHome: true,
    question: 'How does document privacy work?',
    answer:
      'Shop access is strictly isolated by shop membership so only your own team can view your counter. Customer uploads are designed around private handling, safety checks before staff opening, and automatic expiry locks.',
  },
  {
    id: 'when-deleted',
    category: 'Privacy',
    featuredOnHome: true,
    question: 'When are uploaded files deleted?',
    answer: `Uploaded customer files default to a ${DEFAULT_FILE_EXPIRY_HOURS}-hour expiry timer, after which online originals, previews, and saved photo layouts are automatically cleaned up. Any files already printed or explicitly saved locally on a shop PC remain outside remote deletion.`,
  },
  {
    id: 'track-orders',
    category: 'Customers',
    question: 'How can customers track their orders?',
    answer:
      'In the upcoming order workflow, every customer submission generates an order number and a private tracking link showing Received, In Progress, Ready for Pickup, and Collected updates.',
  },
  {
    id: 'no-software',
    category: 'General',
    featuredOnHome: true,
    question: 'Does PrintDesk require additional software?',
    answer:
      'No desktop software, custom printer driver, or phone app is needed. Everything runs in a modern web browser using the USB or network printers already installed on your counter computer.',
  },
] as const;

export const HOME_FAQ_ENTRIES: readonly FaqEntry[] = FAQ_ENTRIES.filter(
  (entry) => entry.featuredOnHome,
);
