# PrintDesk Product Requirements

## 1. Customer Storefront

- Shop-specific QR code and public link.
- Mobile-friendly upload flow without mandatory customer accounts.
- Inputs: customer name, multiple PDF and image uploads, print instructions, and customer-selected file expiry.
- Default expiry: 24 hours from upload completion.
- Outputs: unique order number, private unguessable tracking link, and live order status.

## 2. Supported File Formats

- **V1 Targets** (enabled only after decoder, security, and compatibility verification): `PDF`, `JPG/JPEG`, `PNG`, `WebP`, `JFIF`, `BMP`, `AVIF`, `HEIC/HEIF`, `TIFF/TIF`, `GIF` (still-frame handling).
- **Deferred**: `DOC/DOCX`, `XLS/XLSX`, PowerPoint, Camera RAW, `PSD`, `AI/CDR`, complex professional design formats, archives, and unsupported executable or active content.

## 3. Operator Dashboard

- MSG91 email OTP authentication (subject to service availability) and server-side shop membership authorization.
- Live incoming orders without manual refresh (SSE).
- Search by customer name and order number.
- Display original filenames with extensions and unique internal asset IDs.
- Multiple file selection, file thumbnails, `Print selected`, `Edit selected`, and saved layouts.
- Display expiry countdown and exact expiry timestamp.

## 4. Order Status

- Lifecycle: `Received -> In Progress -> Ready for Pickup -> Collected`.
- Order status, layout print status, and file expiry remain independent.

## 5. PDF Editor

- Page preview, selected page printing, merge, split, rotate, delete, reorder, duplicate, crop, combine images and PDF pages, and multiple pages per sheet.

## 6. Photo Editor & Layout Screen

- Non-destructive editing preserving original files.
- Crop, resize, rotate, flip, brightness, contrast, saturation, Auto Enhance, before/after preview, undo/redo, copy, paste, duplicate, multiple selection, and batch editing.
- Passport photo size presets and custom dimensions in `mm`, `cm`, and `inches`.
- Optional local face detection (MediaPipe) and automatic face centering without facial reconstruction or identity alteration.
- Automatic photo arrangement: number of copies, fill page, automatic additional pages, cutting guides, and mixed photo layouts.
- Editor screen layout: original photos on the left, selected page in the center, contextual editing controls, page thumbnails along the bottom, and visible order number and expiry.

## 7. Layout Management & Printing

- Layout actions: `Save & Close`, `Save as New`, separate named layouts, reopen and edit, and print current edits immediately.
- Independent layout statuses: `Pending Print` and `Printed`.
- Store editing instructions and layout metadata in MongoDB, preserving original asset references without unnecessary duplicate image storage.
- Show page information and source filenames on hover and focus.
- Printing via native browser print preview to USB/network printers using installed drivers: direct original printing, selected page printing, entire layout printing, accurate physical page dimensions, and manual operator print confirmation (never infer print success from closing a dialog). No desktop app, custom driver, or mandatory manual downloads.

## 8. Privacy, Security & File Lifecycle

- Authenticated Cloudinary assets with server-authorized upload/access, content/type/size validation, and malware scanning before staff access.
- Strict shop-level and order-level isolation.
- One immutable expiry timestamp per order; editing, printing, and saving never reset expiry.
- Block new access, saves, and print requests and lock active editors at expiry.
- Delete originals, previews, temporary files, added images, generated outputs, and saved layouts (accounting for Cloudinary derived assets, caches, and backups), retrying failures and verifying deletion before discarding cleanup references.
- Minimal pickup metadata retention requires separate owner confirmation. MongoDB TTL must not be the sole expiry enforcement mechanism. Limitations of previously downloaded/locally saved files must be documented.
