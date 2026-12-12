# PrintDesk Architecture

## 1. Repository Structure (Implemented vs Planned)

### Implemented (Phase 01–02)

- `packages/contracts` (`@printdesk/contracts`): Browser-safe authoritative owner for shared API route paths, HTTP methods, request/response DTOs, Zod schemas, inferred TypeScript types, error codes, status enums, pagination contracts, shared validation/business rules, and format/expiry constants.
- `packages/server-core` (`@printdesk/server-core`): Server-only shared infrastructure consumed exclusively by `backend` and `worker` — centralized Zod env parsing, redacting JSON logger, `AppError` mapping, Mongoose connection pool manager, Cloudinary authenticated-streaming/deletion adapter, and MSG91 Email API v5 delivery adapter.
- `frontend` (`@printdesk/frontend`): Next.js App Router + Tailwind CSS v4 shell with centralized public `NEXT_PUBLIC_*` env validation (`src/lib/env.ts`) and centralized design tokens (`src/app/globals.css`), API clients, hooks, UI components, forms, tables, dialogs, and navigation as features are added.
- `backend` (`@printdesk/backend`): Express 5 API service with centralized routes, controllers, services, repositories, middleware, and database access (`Helmet`, allowlist CORS, request correlation IDs, centralized error mapping, `/health`, `/health/ready`, graceful shutdown).
- `worker` (`@printdesk/worker`): Background worker runtime lifecycle sharing `@printdesk/server-core` for env validation, logging, and MongoDB Atlas connection/disconnection.
- `scripts/` & `.github/`: Automated governance (`check-line-budget.sh`, `check-ssot.mjs`, `check-hygiene.mjs`), DangerJS (`dangerfile.ts`), and CI workflow (`.github/workflows/ci.yml`).

### Planned (Future Phases — Not Yet Implemented)

- `packages/editor-core`: Pure browser-safe image/PDF editing state, non-destructive transform commands, layout arrangement math, and undo/redo history (operator editor only).
- `packages/print-engine`: Pure physical-dimension scaling, multi-photo sheet imposition, cutting-guide geometry, and `pdf-lib` composition helpers.
- Application modules: operator auth/OTP verification, shops/orders/layouts Mongoose models, customer storefront uploads, SSE live order stream, Konva/PDF.js editors, and worker malware/expiry jobs.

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
- **Future MongoDB Collections**: `backend` owns `Shops`, `Users`, `Memberships`, `Sessions`, `OtpVerifications`, `PrintEvents`, `OrderEvents`, `AuditLogs`; `backend` + `worker` share `Orders`, `OrderFiles`, `SavedLayouts`, `CleanupJobs`.

## 4. Storage, Auth, File Lifecycle & Security Boundaries

- **MongoDB Atlas**: Single Mongoose connection pool per process (`autoIndex: false` in production, explicit `MONGODB_DB_NAME`, graceful disconnect).
- **Cloudinary**: Authenticated assets (`type: 'authenticated'`) under `${CLOUDINARY_FOLDER}/shops/{shopId}/orders/{orderId}/{originals|previews|additional|outputs}/`. Delivery uses **authenticated backend streaming only** after verifying authorization and immutable `expiresAt` — no public customer URLs. Sanitized Cloudinary `context` filename metadata is non-authoritative; exact original filenames (with extensions) must be preserved in future order metadata. Account setup still required: enable PDF/ZIP delivery in Cloudinary Security settings.
- **MSG91**: Application-managed OTP delivery via MSG91 Email API v5 (`POST /api/v5/email/send`); OTP generation/hashing/verification deferred to Phase 03. Account setup still required: domain SPF/DKIM/MX verification and OTP email template.
- **Deployment Targets**: Vercel (`frontend`), Render Web Service (`backend`, Node 24 LTS, health `/health` or `/health/ready`), Render Background Worker (`worker`, Node 24 LTS).
