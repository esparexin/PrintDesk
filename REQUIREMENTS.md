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

## 5. PDF Preview & Standard Printing

- Standard preview and native browser printing only (preserve original PDF quality).
- Native browser print controls for printer selection, copies, page ranges, pages per sheet, scaling, orientation, and duplex printing where supported.
- No dedicated PDF editor (no PDF merge, split, crop, reorder, page extraction, manipulation, or editable PDF layout requirements).

## 6. Photo Editor & Layout Screen

- Non-destructive image editing preserving original customer files, with minimal contextual controls and no unnecessary buttons.
- Nine-point unrestricted freeform cropping with independent edge and corner handles and unlocked aspect ratio by default.
- Resize, rotation, flip, and perspective correction.
- Auto Enhance plus manual color adjustments (brightness, contrast, saturation), sharpening, and noise reduction.
- Background removal and replacement.
- Local face detection (MediaPipe) and passport alignment without facial reconstruction or identity alteration.
- Passport photo size presets and custom physical dimensions in `mm`, `cm`, and `inches`.
- Copy, paste, duplicate, undo, redo, multi-selection, and batch editing.
- Automatic photo arrangement (number of copies, fill page, automatic additional pages), cutting guides, and mixed photo layouts.
- Editor screen layout: original photos on the left, selected sheet/image in the center, contextual editing controls, page thumbnails along the bottom, and visible order number and expiry.
- On-demand editor loading and responsiveness: isolate editor/AI/worker bundles strictly from non-editor routes (`0` eager downloads/prefetches); load face detection, background removal, and advanced enhancement only when triggered; use lightweight interactive previews, decoded pixel/dimension limits beyond compressed file size, bounded concurrency and undo/redo history, cancellable background processing, and verified responsiveness across 20-image workflows, repeated open/close cycles, and low-memory devices without backend calls during local edits.

## 7. Photo Layout Management & Printing

- Saved layout actions (photo sheets only): `Save & Close`, `Save as New`, separate named layouts, reopen and edit, and print current edits immediately.
- Independent layout statuses: `Pending Print` and `Printed`.
- Store photo editing instructions and layout metadata in MongoDB, preserving original asset references without unnecessary duplicate image storage.
- Show page information and source filenames on hover and focus.
- Native browser print preview to USB/network printers using installed drivers: direct original PDF and photo printing, photo layout printing, accurate physical dimensions, and manual operator print confirmation (never infer print success from closing a dialog). No desktop app, custom driver, or mandatory manual downloads.
- Generate full-resolution print output strictly on demand when printing or exporting while preserving original image quality and physical dimensions.

## 8. Privacy, Security & File Lifecycle

- Private authenticated AWS S3 customer storage with server-authorized presigned staging upload, backend authenticated streaming access, and server-side validation (approved V1 extension allowlist, MIME-to-extension matching, size limits, executable/script/archive rejection, magic-byte signature verification, and format structural validation) before staging promotion (`VALIDATED`) and staff visibility for preview, editing, downloading, or printing.
- External malware scanning (including AWS GuardDuty) is not required for V1 (`MALWARE_SCANNER_PROVIDER=none`). Unscanned validated files are marked `VALIDATED` and must never be falsely classified as `CLEAN` or malware-scanned; future external malware scanner integration remains preserved via configuration without mandatory runtime dependencies.
- Documented V1 residual risks: validation-only mode verifies format identity and structure without signature/heuristic antivirus scanning of embedded payloads inside structurally valid PDFs or images, and files already downloaded or saved locally on operator devices remain outside automatic S3 expiry deletion.
- Strict shop-level, order-level, and environment-prefix isolation keeping permanent branding assets separate.
- One immutable expiry timestamp per order; editing, printing, and saving never reset expiry.
- Block new access, saves, and print requests and lock active editors at expiry.
- Never persist private customer images in `localStorage`, `IndexedDB`, Service Worker caches, or persistent browser storage; cancel pending jobs and purge in-memory/temporary object URLs, bitmaps, and image caches on editor close or order expiry.
- Version-aware verified deletion across originals, previews, staging uploads, added images, generated outputs, and saved layouts, retrying failures until deletion is verified before discarding cleanup references (with S3 lifecycle rules as secondary safeguards only).
- Keep operator/editor/customer UI branding (`PrintDesk · Powered by Palnadu.dev` linking safely to `https://palnadu.dev`) strictly outside customer print output: never add watermarks or branding to printed documents, original uploaded files, exported PDFs, printed photos, or generated passport photo sheets.
- Minimal pickup metadata retention requires separate owner confirmation. MongoDB TTL must not be the sole expiry enforcement mechanism. Limitations of previously downloaded/locally saved files must be documented.
- **Customer-Authorized File Downloads**: Customers may optionally authorize Shop Owners and active Operators to download individual original files via an unchecked-by-default upload consent checkbox (`Allow the shop owner and authorized staff to download my files.`) with explicit help text for online application/registration services and disclosure that downloaded copies may remain on shop devices after PrintDesk expiry. Customers may grant or revoke consent at any time before expiry on the private order tracking page (`/track/{token}`). Download consent stays strictly independent of Preview, Edit, and Print eligibility, defaults legacy orders to download denied, never extends expiry or creates bulk/ZIP/public URLs, completely hides unavailable Download controls in operator UIs without disabled buttons or locks, enforces fresh backend RBAC + consent + readiness + expiry checks (`ORDER_DOWNLOAD_CONSENT_*` & `ORDER_FILE_DOWNLOAD_*` audits), and is not DRM against already-downloaded or otherwise captured files.

## 9. Accounts, Staff Invitations, Subscriptions & Platform Administration (Phase 10 V1.0)

- **Account Profile, Email Change & Sessions**: Authenticated users can manage display name, change account email through a dual-OTP challenge (separate 6-digit codes verified against both current and new emails with session rotation), and list or revoke active sessions across devices.
- **Owner Subscription Ownership & Billing Cycles**: Subscriptions attach per owner account, support monthly and yearly plans, and provide a 30-day free trial. Expired subscriptions must block new customer order submissions while allowing existing authorized orders to finish.
- **Super Admin Dynamic Plan Configuration & Reuse**: Monthly/yearly plan prices (integer minor units) and maximum shops/staff limits per owner are dynamically configurable by Super Admin using explicit `DRAFT` and `PUBLISHED` plan states. Incomplete, missing, null, undefined, or non-positive required configuration values must be rejected (never treating missing prices as `0` or missing limits as unlimited), and updates must preserve historical subscription periods, plan-price snapshots, and payment records. Existing order upload, file size, storage, expiry (`FILE_UPLOAD_POLICY`, `FILE_EXPIRY_HOURS_OPTIONS`), and editor resource (`EDITOR_RESOURCE_LIMITS`) caps are reused directly without duplicate limits or unapproved aggregate quotas.
- **Centralized Dual-Method Payments**: Support mandatory Razorpay online checkout (server-authoritative plan pricing in integer minor units, server-side payment and webhook signature verification, idempotent activation, separate test/production keys, and on-demand script loading only when an owner initiates payment) alongside manual offline payment submissions verified by Super Admin approval. Both paths must share one centralized subscription, billing, invoice/receipt, entitlement, and audit architecture without duplicate logic.
- **Staff Invitations & Super Admin**: Staff onboarding requires explicit owner email invitation and staff acceptance within a 24-hour expiry window before activating `OPERATOR` membership; new V1 shops restrict ownership to one `OWNER` per shop (preventing new additional `OWNER` invitations/promotions while preserving existing `OWNER` memberships, last-owner protection, and pre-existing multi-shop/multi-owner accounts without automatic modification) and hold additional owned-shop registration while allowing non-owner `OPERATOR` users to register their own first shop. A dedicated secure Platform Super Admin boundary governs moderation, dynamic plan publishing, audit inspection, and trial/entitlement configuration.
- **Pending Owner Decisions**: GST/tax calculation rules, refund/cancellation policies, recurring payment mandates, and `/contact`, `/privacy`, `/terms` copy remain pending owner confirmation and must never be fabricated.
