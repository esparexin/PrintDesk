# PrintDesk Architecture

## 1. Repository Structure (Implemented vs Planned)

### Implemented (Phase 01–02)

- `packages/contracts` (`@printdesk/contracts`): Browser-safe shared Zod schemas, inferred TypeScript types, error codes, status enums, pagination contracts, health/readiness DTOs, and format/expiry constants.
- `packages/server-core` (`@printdesk/server-core`): Server-only shared infrastructure consumed exclusively by `backend` and `worker` — centralized Zod env parsing, redacting JSON logger, `AppError` mapping, Mongoose connection pool manager, Cloudinary authenticated-streaming/deletion adapter, and MSG91 Email API v5 delivery adapter.
- `frontend` (`@printdesk/frontend`): Next.js App Router + Tailwind CSS v4 shell with public `NEXT_PUBLIC_*` env validation (`src/lib/env.ts`).
- `backend` (`@printdesk/backend`): Express 5 API service with Helmet security headers, allowlist CORS, request correlation IDs, centralized error mapping, `/health` (liveness), `/health/ready` (DB readiness), and graceful shutdown.
- `worker` (`@printdesk/worker`): Background worker runtime lifecycle sharing `@printdesk/server-core` for env validation, logging, and MongoDB Atlas connection/disconnection.
- `scripts/` & `.github/`: Automated governance (`check-line-budget.sh`, `check-ssot.mjs`, `check-hygiene.mjs`), DangerJS (`dangerfile.ts`), and CI workflow (`.github/workflows/ci.yml`).

### Planned (Future Phases — Not Yet Implemented)

- `packages/editor-core`: Pure browser-safe image/PDF editing state, non-destructive transform commands, layout arrangement math, and undo/redo history (operator editor only).
- `packages/print-engine`: Pure physical-dimension scaling, multi-photo sheet imposition, cutting-guide geometry, and `pdf-lib` composition helpers.
- Application modules: operator auth/OTP verification, shops/orders/layouts Mongoose models, customer storefront uploads, SSE live order stream, Konva/PDF.js editors, and worker malware/expiry jobs.

## 2. Dependency Boundaries

- `packages/contracts` may import only `zod` and relative modules.
- `packages/server-core` may import only `@printdesk/contracts`, `zod`, `mongoose`, `cloudinary`, and Node built-ins (`node:*`). `frontend` and `packages/contracts` must never import `@printdesk/server-core`.
- `frontend`, `backend`, and `worker` depend on `@printdesk/contracts` (and `backend`/`worker` on `@printdesk/server-core`) and must never import from one another directly.

## 3. Layering & Future Data Ownership

- **Frontend**: `Page -> Component -> Hook -> API Client -> Shared Contracts`
- **Backend**: `Route -> Validation -> Controller -> Service -> Repository -> Model`
- **Worker**: `Job -> Service -> Repository / Storage Adapter`
- **Future MongoDB Collections**: `backend` owns `Shops`, `Users`, `Memberships`, `Sessions`, `OtpVerifications`, `PrintEvents`, `OrderEvents`, `AuditLogs`; `backend` + `worker` share `Orders`, `OrderFiles`, `SavedLayouts`, `CleanupJobs`.

## 4. Storage, Auth, File Lifecycle & Security Boundaries

- **MongoDB Atlas**: Single Mongoose connection pool per process (`autoIndex: false` in production, explicit `MONGODB_DB_NAME`, graceful disconnect).
- **Cloudinary**: Authenticated assets (`type: 'authenticated'`) under `printdesk/shops/{shopId}/orders/{orderId}/{originals|previews|additional|outputs}/`. Delivery uses **authenticated backend streaming only** after verifying authorization and immutable `expiresAt` — no public customer URLs. Account setup still required: enable PDF/ZIP delivery in Cloudinary Security settings.
- **MSG91**: Application-managed OTP delivery via MSG91 Email API v5 (`POST /api/v5/email/send`); OTP generation/hashing/verification deferred to Phase 03. Account setup still required: domain SPF/DKIM/MX verification and OTP email template.
- **Deployment Targets**: Vercel (`frontend`), Render Web Service (`backend`, Node 24 LTS, health `/health` or `/health/ready`), Render Background Worker (`worker`, Node 24 LTS).
