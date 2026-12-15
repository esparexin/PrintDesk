/**
 * Factual starter legal templates aligned with PrintDesk architecture and Indian compliance.
 * Leaves owner-specific contacts, GSTIN, registered address, and refund rules blank for admin entry.
 */

export const STARTER_PRIVACY_POLICY = [
  '1. Scope & Roles: PrintDesk (operated by Palnadu.dev) provides browser-based workflow software connecting independent print shops with their customers. Each print shop independently operates its printing counter and physical services.',
  '2. Account & Billing Data: Shop owners, staff operators, and administrators sign in via passwordless 6-digit email OTP. PrintDesk stores account name, email address, shop membership role, server-managed session records, and subscription billing/invoice records (via Razorpay or manual verification).',
  '3. Customer Uploads & Private Storage: Customers submit files via shop QR links (/s/{shopSlug}) without creating an account. Files undergo server-side extension, MIME, size, magic-byte, and structural checks (marked VALIDATED; no external antivirus payload scan in V1) and are stored in private AWS S3 buckets streamed only to active shop members.',
  '4. Local Browser Photo Editing & AI Tools: Photo adjustments, passport alignment, and background removal run locally inside the operator browser Web Worker using self-hosted MediaPipe WASM/TFLite models. Customer images are not uploaded to external AI APIs and are never stored in localStorage, IndexedDB, or Service Worker caches.',
  '5. Retention & Automatic Expiry: Customers select an immutable expiry window (1, 6, 24, 48, or 72 hours; default 24 hours) on upload. Previewing, editing, or printing does not extend expiry. Upon expiry, access locks and S3 files plus saved layouts are removed via version-aware verified deletion.',
  '6. Download Consent & Local Copies: Staff cannot download original files unless the customer explicitly enables the unchecked-by-default download permission checkbox on upload or on /track/{token}. Customers may revoke permission before expiry; copies already downloaded or printed on shop devices remain outside automatic remote deletion.',
  '7. Cookies & Browser Storage: Guest customers receive zero cookies. Authenticated operators receive one strictly necessary HttpOnly session cookie (printdesk_session) and ephemeral sessionStorage UI disclosure state. No advertising or third-party tracking cookies are used.',
  '8. Third-Party Processors, Children & Rights: Core infrastructure uses AWS S3, MongoDB Atlas, MSG91 (OTP/invitation emails), and Razorpay (owner payments on checkout). Services are intended for adults (18+); minors should submit print jobs only through a parent or guardian. Contact the published Grievance Officer for access, correction, erasure, or breach inquiries.',
].join('\n\n');

export const STARTER_TERMS_BODY = [
  '1. Software vs. Physical Printing Services: PrintDesk supplies SaaS workflow software only. Independent print shops control pricing, print quality, physical fulfillment, and counter operations. Palnadu.dev retains sole ownership of PrintDesk software, branding, and source code; customers retain ownership of their uploaded content.',
  '2. Owner & Staff Accounts: Accounts are restricted to individuals 18 years or older. In V1, each owner account may register one shop and invite staff as Operators under a 24-hour invitation link. Shop owners and staff must accept the Shop & Operator Confidentiality Agreement before accessing customer files.',
  '3. Acceptable Use & Restricted Documents: Users must only upload documents or photos they are authorized to print. Executables, scripts, archives, oversized files (>50 MB/file or >150 MB/order), unlawful content, and copyright-infringing materials are prohibited. For identity documents such as Aadhaar, customers are advised to upload masked Aadhaar copies unless an unmasked copy is strictly required.',
  '4. Subscriptions, Taxes & Refunds: Owner accounts receive a 30-day free trial from first shop activation, followed by configured monthly or yearly INR plans. Expired subscriptions pause new customer uploads while permitting active orders to finish before expiry. Review the published GST/tax note and Cancellation & Refund Policy before payment.',
  '5. Browser Limitations & Disclaimers: PrintDesk uses authenticated streaming and ephemeral in-memory previews, but no browser application can technically prevent OS screenshots, screen recordings, external camera photos, or virtual PDF printers. Nothing in these terms excludes non-excludable rights under Indian law.',
].join('\n\n');

export const STARTER_CUSTOMER_FILE_PROTECTION_BODY = [
  '1. Confidentiality Mandate: Customer PDFs, photographs, identity documents, and print instructions are strictly confidential and may be accessed solely to fulfill the requested print order.',
  '2. Customer-Controlled Download Permission: Download permission is disabled by default. Shops and staff may download original files only when explicitly authorized by the customer, and authorization never permits unrelated use, redistribution, or indefinite retention.',
  '3. Prohibited Shop & Staff Conduct: Shop owners and operators are strictly prohibited from downloading files without authorization, capturing screenshots or screen recordings, photographing displays with external devices, extracting files via browser DevTools, cache, Save As, or virtual PDF printers, copying files to USB/external drives, sharing via WhatsApp/Telegram/email, or uploading customer files to external websites or third-party AI tools.',
  '4. Incident & Copyright Takedown: Suspected unauthorized access, leakage, or copyright infringement must be reported immediately to the published Grievance Officer for investigation, takedown (within 36 hours for valid Rule 75 copyright notices; 24 hours for urgent Rule 3(2)(b) imagery complaints), and statutory reporting.',
].join('\n\n');

export const STARTER_SHOP_OPERATOR_AGREEMENT_BODY = [
  '1. Binding Confidentiality & Access Scope: By registering a shop or accepting an Operator invitation, the Shop Owner and each individual Operator agree to access customer files exclusively through authorized PrintDesk sessions for active print fulfillment.',
  '2. Owner Accountability & Supervision: The Shop Owner is responsible for verifying staff trustworthiness, securing physical counter computers and printers, preventing unauthorized copying or display photography, and promptly revoking departing staff access.',
  '3. Prohibited Retention & Disposal: Once an authorized download or physical print is completed, any temporary local files or misprints containing personal or identity data (including Aadhaar/PAN/passport photos) must be securely deleted or shredded.',
  '4. Breach Reporting & Indemnification: Shop Owners and Operators must notify PrintDesk immediately upon discovering any unauthorized download, device compromise, or data leak, cooperate fully with incident audits and regulatory inquiries, and indemnify Palnadu.dev for losses arising from their breach of these confidentiality obligations, subject to applicable Indian law.',
].join('\n\n');

export const STARTER_TELUGU_SUMMARY_BODY = [
  'ముఖ్య గమనిక (తెలుగు సారాంశం):',
  '1. సేవా పరిధి: PrintDesk (Palnadu.dev) అనేది ప్రింట్ షాపులు మరియు కస్టమర్లను అనుసంధానించే సాఫ్ట్‌వేర్ సేవ మాత్రమే. భౌతిక ప్రింటింగ్ మరియు కౌంటర్ సేవలను సంబంధిత ప్రింట్ షాప్ స్వతంత్రంగా నిర్వహిస్తుంది.',
  '2. ఫైల్ గోప్యత & గడువు: కస్టమర్లు ఖాతా లేకుండానే ఫైళ్లను పంపవచ్చు. అప్‌లోడ్ చేసేటప్పుడు కస్టమర్ ఎంచుకున్న సమయం (1, 6, 24, 48 లేదా 72 గంటలు; సాధారణంగా 24 గంటలు) ముగిసిన తర్వాత ఫైళ్లు ఆన్‌లైన్ నిల్వ నుండి స్వయంచాలకంగా తొలగించబడతాయి.',
  '3. డౌన్‌లోడ్ అనుమతి: కస్టమర్ స్పష్టంగా అనుమతిస్తేనే షాప్ సిబ్బంది అసలు ఫైళ్లను డౌన్‌లోడ్ చేయగలరు. గడువు ముగిసేలోపు కస్టమర్లు /track/{token} పేజీలో ఈ అనుమతిని రద్దు చేయవచ్చు.',
  '4. షాప్ సిబ్బంది బాధ్యత & బ్రౌజర్ పరిమితులు: అనుమతి లేకుండా ఫైళ్లను డౌన్‌లోడ్ చేయడం, స్క్రీన్‌షాట్లు తీయడం, ఫోటోలు తీయడం, WhatsApp/ఇమెయిల్ ద్వారా పంపడం లేదా బయటి AI వెబ్‌సైట్లలో అప్‌లోడ్ చేయడం పూర్తిగా నిషేధం. అయితే ఇప్పటికే ప్రింట్ చేసిన లేదా డౌన్‌లోడ్ చేసిన కాపీలను బ్రౌజర్ రిమోట్‌గా తొలగించలేదు.',
  '5. ఫిర్యాదులు & నియంత్రణ భాష: ఏవైనా గోప్యత లేదా కాపీరైట్ ఫిర్యాదుల కోసం Legal Centre లో ప్రచురించిన Grievance Officer ను సంప్రదించండి. ఈ తెలుగు సారాంశం కేవలం అవగాహన కోసం మాత్రమే; చట్టపరమైన అంశాల్లో ఇంగ్లీష్ నిబంధనలే తుది ప్రమాణంగా ఉంటాయి.',
].join('\n\n');

export const GRIEVANCE_SLA_DISCLOSURES: readonly string[] = [
  'IT (Intermediary Guidelines) Rules, 2021: Complaints are acknowledged within 24 hours and resolved within 15 days (or 24 hours for urgent non-consensual imagery/impersonation complaints). Unresolved IT Rules grievances may be appealed to the Grievance Appellate Committee (gac.gov.in) within 30 days.',
  'Consumer Protection (E-Commerce) Rules, 2020: Consumer billing or service complaints are acknowledged within 48 hours and resolved within 1 month (30 days).',
  'Copyright Rules, 2013 (Rule 75): Valid written copyright takedown notices are acted upon within 36 hours subject to the 21-day court-order procedure.',
  'CERT-In & Security Incidents: Report suspected unauthorized downloads, account compromises, or data leaks immediately via the Grievance Officer or support channel.',
];
