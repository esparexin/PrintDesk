# PrintDesk Architecture

## 1. Repository Structure (Implemented vs Planned)

### Implemented (Phase 01–03)

- `packages/contracts` (`@printdesk/contracts`): Browser-safe authoritative owner for shared API route paths (`AUTH_ROUTES`, `SHOP_ROUTES`, `ORDER_ROUTES`, `HEALTH_ROUTES`), HTTP methods, request/response DTOs, Zod schemas (`auth.ts`, `shop.ts`, `orders.ts`, `api.ts`), inferred TypeScript types, error codes, role/status enums, pagination contracts, OTP/session/upload policies (`20` files, `50 MB` file, `150 MB` order, `1/6/24/48/72h` presets), slug/order-number (`PD-1001`) rules, and format/expiry constants.
- `packages/server-core` (`@printdesk/server-core`): Server-only shared infrastructure consumed exclusively by `backend` and `worker` — centralized Zod env parsing (`parseAuthEnv`, `parseBackendEnv`, `parseS3Env`, `parseMsg91Env`, etc.), HMAC/opaque-token crypto utilities (`crypto.ts`), redacting JSON logger, `AppError` mapping, Mongoose connection pool manager, shared order/upload/cleanup Mongoose models & repositories (`persistence/`: `UploadSession`, `ShopCounter`, `Order`, `OrderFile`, `OrderEvent`, `CleanupJob`), private AWS S3 storage/streaming/version-aware deletion adapter (`s3.ts`), and MSG91 Email API v5 delivery adapter.
- `frontend` (`@printdesk/frontend`): Next.js App Router + Tailwind CSS v4 application (`Plus Jakarta Sans` via `next/font/google`) maintaining three independent presentation layouts:
  1. **Public Marketing Website** (`/` `[home]`, `/features`, `/how-it-works`, `/about`, `/faq`): `MarketingShell` with centralized desktop/mobile drawer navigation (`src/lib/site/navigation.ts`), responsive footer, original lightweight vector workflow illustrations, AEO FAQ accordion (`src/lib/site/faq.ts`), canonical metadata (`src/lib/seo/metadata.ts`), JSON-LD (`src/lib/seo/jsonLd.ts`), `/robots.txt`, `/sitemap.xml`, and meaningful `not-found.tsx`. Production canonical origin: `https://printdesk.palnadu.dev`; Search Console uses DNS TXT verification.
  2. **Customer QR Storefront** (`/s/[shopSlug]`): `AppShell` without marketing navigation, permanent `noindex`, public shop identification only.
  3. **Auth & Operator Workspace** (`/login`, `/register`, `/dashboard`): `AppShell` without marketing navigation, permanent `noindex`, reusing email OTP, centralized session/CSRF store (`src/lib/sessionStore.ts`, single shared check across marketing headers and operator routes), request cancellation/deduplication (`src/lib/apiClient.ts`, `src/lib/requestDedupe.ts` targeting `https://apipd.palnadu.dev`), offline QR (`src/lib/qr.ts`), and shop/team management.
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
- Application modules: Phase 06C–06E customer upload/tracking APIs, malware scan & verified expiry worker, storefront UI (`/s/[shopSlug]` upload & `/track/[token]`), Phase 07 operator live orders & SSE dashboard, Phase 08 native PDF/image printing, `SavedLayouts`/`PrintEvents` models, and Phase 09 Konva/Canvas/MediaPipe image editor.

## 2. Dependency Boundaries

- `packages/contracts` may import only `zod` and relative modules.
- `packages/server-core` may import only `@printdesk/contracts`, `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `zod`, `mongoose`, and Node built-ins (`node:*`). `frontend` and `packages/contracts` must never import `@printdesk/server-core`.
- `packages/editor-core` and `packages/print-engine` (when implemented) must remain browser-safe and may import only `@printdesk/contracts`, relative modules, and approved pure calculation/rendering dependencies; they must never import `@printdesk/server-core`, app workspaces, `express`, `mongoose`, `@aws-sdk/*`, or `node:*`.
- `frontend`, `backend`, and `worker` depend on `@printdesk/contracts` (and `backend`/`worker` on `@printdesk/server-core`) and must never import from one another directly.
- `frontend` must never import provider SDKs (`@aws-sdk/*`, `mongoose`) or call raw `fetch`/scattered API URLs outside `frontend/src/lib/apiClient.ts`; pages and UI components must consume hooks rather than importing `src/lib/api/*` directly. `backend` and `worker` must access AWS S3 only via `@printdesk/server-core`.
- Direct `process.env` reads are restricted exclusively to `packages/server-core/src/env.ts` and `frontend/src/lib/env.ts`.

## 3. Layering & Future Data Ownership

- **Frontend**: `Page -> Component -> Hook -> API Client -> Shared Contracts`
- **Backend**: `Route -> Validation -> Controller -> Service -> Repository -> Model`
- **Worker**: `Job -> Service -> Repository / Storage Adapter`
- **Shared Persistence & Future Data Ownership**: Authoritative Mongoose models/repositories shared by `backend` and `worker` (`UploadSessions`, `ShopCounters`, `Orders`, `OrderFiles`, `OrderEvents`, `CleanupJobs`) live in `packages/server-core/src/persistence/`. Auth/shop-only models (`Users`, `Shops`, `Memberships`, `OtpVerifications`, `Sessions`, `AuditLogs`) remain in `backend`. Future phases will add `SavedLayouts` and `PrintEvents`.

## 4. Storage, Auth, File Lifecycle & Security Boundaries

- **MongoDB Atlas**: Single Mongoose connection pool per process (`autoIndex: false` in production, explicit `MONGODB_DB_NAME`, graceful disconnect).
- **Private AWS S3 Storage & GuardDuty**: All customer assets reside in a private S3 bucket (Public Access Blocked, HTTPS/encryption enforced, environment-isolated via `S3_PREFIX`: `printdesk/development` or `printdesk/production`). Customer uploads use short-lived, server-authorized presigned `PutObject` grants into an isolated staging prefix (`{S3_PREFIX}/staging/shops/{shopId}/orders/{batchOrOrderId}/{uploadId}`) with overwrite/replay prevention (`IfNoneMatch: '*'`). AWS GuardDuty Malware Protection targets `{S3_PREFIX}/staging/` exclusively—preventing duplicate scans on promoted assets or permanent branding (`printdesk/branding/v1/`, `{S3_PREFIX}/shops/{shopId}/branding`)—and staged files stay inaccessible to staff until `GuardDutyMalwareScanStatus=NO_THREATS_FOUND` (verified via `packages/server-core/src/guardDuty.ts` + `worker/src/scanner.ts`, bound to `VersionId`/`ETag`) promotes them (`TaggingDirective: 'REPLACE'`) to `{S3_PREFIX}/shops/{shopId}/orders/{orderId}/{originals|previews|additional|outputs}/{assetId}`. Delivery uses **authenticated backend `GetObject` streaming** (`Range` support, zero buffering, immutable `expiresAt`); deletion uses idempotent, version-aware purge across both `/staging/` and `/orders/`, protected from touching branding. Live activation stays gated behind `CUSTOMER_UPLOADS_ENABLED=false` and `MALWARE_SCANNER_PROVIDER`.
- **MSG91 & Sessions**: Application-managed OTP generation/hashing in `backend` delivered via MSG91 Email API v5 (`POST /api/v5/email/send` in `packages/server-core`), paired with 7-day server-managed sessions (`HttpOnly` cookies + session-bound CSRF tokens). Account setup still required: domain SPF/DKIM/MX verification, OTP email template, `MSG91_*` credentials, and `SESSION_SECRET`.
- **Deployment & Origin Mapping**: Vercel (`frontend` at `https://printdesk.palnadu.dev`), Render Web Service (`backend` at `https://apipd.palnadu.dev`, Node 24 LTS, health `/health` or `/health/ready`), Render Background Worker (`worker`, Node 24 LTS). Production frontend and backend are same-site but cross-origin: `FRONTEND_ORIGIN=https://printdesk.palnadu.dev` uses an explicit CORS allowlist (`credentials: true`), `SameSite=None; Secure; HttpOnly` host-only cookies, and `x-csrf-token` validation (production auth round-trip pending live deployment verification).
