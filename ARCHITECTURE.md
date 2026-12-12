# PrintDesk Architecture

## 1. Repository Structure (Implemented vs Planned)

### Implemented (Phase 01–03)

- `packages/contracts` (`@printdesk/contracts`): Browser-safe authoritative owner for shared API route paths (`AUTH_ROUTES`, `SHOP_ROUTES`, `HEALTH_ROUTES`), HTTP methods, request/response DTOs, Zod schemas (`auth.ts`, `shop.ts`, `api.ts`), inferred TypeScript types, error codes, role/status enums, pagination contracts, OTP/session policies, slug rules, and format/expiry constants.
- `packages/server-core` (`@printdesk/server-core`): Server-only shared infrastructure consumed exclusively by `backend` and `worker` — centralized Zod env parsing (`parseAuthEnv`, `parseBackendEnv`, `parseMsg91Env`, etc.), HMAC/opaque-token crypto utilities (`crypto.ts`), redacting JSON logger, `AppError` mapping, Mongoose connection pool manager, Cloudinary authenticated-streaming/deletion adapter, and MSG91 Email API v5 delivery adapter.
- `frontend` (`@printdesk/frontend`): Next.js App Router + Tailwind CSS v4 application (`Plus Jakarta Sans` via `next/font/google`) maintaining three independent presentation layouts:
  1. **Public Marketing Website** (`/` `[home]`, `/features`, `/how-it-works`, `/about`, `/faq`): `MarketingShell` with centralized desktop/mobile drawer navigation (`src/lib/site/navigation.ts`), responsive footer, original lightweight vector workflow illustrations, AEO FAQ accordion (`src/lib/site/faq.ts`), canonical metadata (`src/lib/seo/metadata.ts`), JSON-LD (`src/lib/seo/jsonLd.ts`), `/robots.txt`, `/sitemap.xml`, and meaningful `not-found.tsx`. Production canonical origin: `https://printdesk.palnadu.dev`; Search Console uses DNS TXT verification.
  2. **Customer QR Storefront** (`/s/[shopSlug]`): `AppShell` without marketing navigation, permanent `noindex`, public shop identification only.
  3. **Auth & Operator Workspace** (`/login`, `/register`, `/dashboard`): `AppShell` without marketing navigation, permanent `noindex`, reusing email OTP, session/CSRF (`src/lib/apiClient.ts` targeting `https://apipd.palnadu.dev`), offline QR (`src/lib/qr.ts`), and shop/team management.
  - Official static branding lives cleanly in `frontend/public/branding/` (`logo.svg`, `header.svg`, `mark.svg`, `icon-32.png`, `icon-180.png`, `icon-512.png`) and `src/lib/branding.ts` without exposing private S3 storage.
  - Deferred until owner-provided content/policy confirmation: `/contact`, `/privacy`, `/terms`, and live Google Search Console verification.
- `backend` (`@printdesk/backend`): Express 5 API service enforcing `Route -> Validation -> Controller -> Service -> Repository -> Model`:
  - Auth & session lifecycle: application-managed 6-digit email OTP (HMAC-SHA256 bound, 10m expiry, 5 max attempts, 60s resend cooldown, atomic single-use consumption, IP rate limiting), 7-day server-managed sessions (`HttpOnly` cookie + DB-verified `x-csrf-token`), logout, and active shop switching.
  - Shop & QR lifecycle: self-service shop registration, multi-shop `OWNER`/`OPERATOR` memberships (stored strictly in `Membership` without duplicate owner fields), owner-only settings/team mutations, last-owner protection, permanent immutable `slug` preserving `/s/{shopSlug}`, cross-shop isolation, and public slug lookup (`GET /api/v1/public/shops/:shopSlug`).
  - Mongoose models implemented: `Users`, `Shops`, `Memberships`, `OtpVerifications`, `Sessions`, `AuditLogs` (with unique, compound, and TTL indexes plus explicit expiry enforcement).
- `worker` (`@printdesk/worker`): Background worker runtime lifecycle sharing `@printdesk/server-core` for env validation, logging, and MongoDB Atlas connection/disconnection.
- `scripts/` & `.github/`: Automated governance (`check-line-budget.sh`, `check-ssot.mjs`, `check-hygiene.mjs`), DangerJS (`dangerfile.ts`), and CI workflow (`.github/workflows/ci.yml`).

### Planned (Future Phases — Not Yet Implemented)

- `packages/editor-core`: Pure browser-safe image editing state, 9-point freeform crop and perspective transform commands, background/color/sharpen adjustments, layout arrangement math, and undo/redo history (operator image editor only; no PDF editor).
- `packages/print-engine`: Pure physical-dimension scaling, multi-photo sheet imposition, and cutting-guide geometry helpers (PDFs use standard original preview and native browser printing).
- Application modules: customer file uploads, `Orders`/`OrderFiles`/`SavedLayouts`/`PrintEvents`/`OrderEvents`/`CleanupJobs` models, SSE live order stream, Konva/Canvas/MediaPipe image editor, standard PDF preview and native browser printing, and worker malware/expiry cleanup jobs.

## 2. Dependency Boundaries

- `packages/contracts` may import only `zod` and relative modules.
- `packages/server-core` may import only `@printdesk/contracts`, `zod`, `mongoose`, `cloudinary`, and Node built-ins (`node:*`). `frontend` and `packages/contracts` must never import `@printdesk/server-core`.
- `packages/editor-core` and `packages/print-engine` (when implemented) must remain browser-safe and may import only `@printdesk/contracts`, relative modules, and approved pure calculation/rendering dependencies; they must never import `@printdesk/server-core`, app workspaces, `express`, `mongoose`, `cloudinary`, or `node:*`.
- `frontend`, `backend`, and `worker` depend on `@printdesk/contracts` (and `backend`/`worker` on `@printdesk/server-core`) and must never import from one another directly.
- `frontend` must never import provider SDKs (`cloudinary`, `mongoose`) or call raw `fetch`/scattered API URLs outside its centralized API client; `backend` and `worker` must access Cloudinary only via `@printdesk/server-core`.
- Direct `process.env` reads are restricted exclusively to `packages/server-core/src/env.ts` and `frontend/src/lib/env.ts`.

## 3. Layering & Future Data Ownership

- **Frontend**: `Page -> Component -> Hook -> API Client -> Shared Contracts`
- **Backend**: `Route -> Validation -> Controller -> Service -> Repository -> Model`
- **Worker**: `Job -> Service -> Repository / Storage Adapter`
- **Future MongoDB Collections**: `backend` + `worker` will share `Orders`, `OrderFiles`, `SavedLayouts`, `CleanupJobs`, plus event logs (`PrintEvents`, `OrderEvents`).

## 4. Storage, Auth, File Lifecycle & Security Boundaries

- **MongoDB Atlas**: Single Mongoose connection pool per process (`autoIndex: false` in production, explicit `MONGODB_DB_NAME`, graceful disconnect).
- **Cloudinary**: Authenticated assets (`type: 'authenticated'`) under `${CLOUDINARY_FOLDER}/shops/{shopId}/orders/{orderId}/{originals|previews|additional|outputs}/`. Delivery uses **authenticated backend streaming only** after verifying authorization and immutable `expiresAt` — no public customer URLs. Sanitized Cloudinary `context` filename metadata is non-authoritative; exact original filenames (with extensions) must be preserved in future order metadata. Account setup still required: enable PDF/ZIP delivery in Cloudinary Security settings.
- **MSG91 & Sessions**: Application-managed OTP generation/hashing in `backend` delivered via MSG91 Email API v5 (`POST /api/v5/email/send` in `packages/server-core`), paired with 7-day server-managed sessions (`HttpOnly` cookies + session-bound CSRF tokens). Account setup still required: domain SPF/DKIM/MX verification, OTP email template, `MSG91_*` credentials, and `SESSION_SECRET`.
- **Deployment & Origin Mapping**: Vercel (`frontend` at `https://printdesk.palnadu.dev`), Render Web Service (`backend` at `https://apipd.palnadu.dev`, Node 24 LTS, health `/health` or `/health/ready`), Render Background Worker (`worker`, Node 24 LTS). Production frontend and backend are same-site but cross-origin: `FRONTEND_ORIGIN=https://printdesk.palnadu.dev` uses an explicit CORS allowlist (`credentials: true`), `SameSite=None; Secure; HttpOnly` host-only cookies, and `x-csrf-token` validation (production auth round-trip pending live deployment verification).
