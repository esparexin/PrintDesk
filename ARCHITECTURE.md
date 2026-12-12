# PrintDesk Architecture

## 1. Repository Structure (Implemented vs Planned)

### Implemented (Phase 01 Foundation)

- `packages/contracts` (`@printdesk/contracts`): Browser-safe shared Zod schemas, inferred TypeScript types, error codes, status enums, pagination contracts, and format/expiry constants.
- `frontend` (`@printdesk/frontend`): Minimal Next.js App Router + React + TypeScript strict + Tailwind CSS v4 shell.
- `backend` (`@printdesk/backend`): Minimal Node.js + Express 5 + TypeScript strict service exposing `/health`.
- `worker` (`@printdesk/worker`): Minimal Node.js + TypeScript strict runtime status module.
- `scripts/` & `.github/`: Automated governance (`check-line-budget.sh`, `check-ssot.mjs`, `check-hygiene.mjs`), DangerJS (`dangerfile.ts`), and CI workflow (`.github/workflows/ci.yml`).

### Planned (Future Phases — Not Yet Implemented)

- `packages/editor-core`: Pure browser-safe image/PDF editing state, non-destructive transform commands, layout arrangement math, and undo/redo history (consumed by operator editor only).
- `packages/print-engine`: Pure physical-dimension scaling, multi-photo sheet imposition, cutting-guide geometry, and `pdf-lib` composition helpers.
- Application modules in `frontend` (storefront, operator dashboard, Konva/PDF.js editors), `backend` (auth, orders, SSE, Cloudinary/MongoDB/MSG91 adapters), and `worker` (malware scan, expiry cleanup, retries).

## 2. Dependency Boundaries

- `packages/contracts` may import only `zod` and relative modules. It must remain free of Node built-ins, database drivers, Express, React, and Next.js.
- `frontend`, `backend`, and `worker` depend on `@printdesk/contracts` and must never import from one another directly.
- Planned `editor-core` and `print-engine` packages will remain browser-compatible and lazy-loaded strictly inside operator editor routes, never in customer upload pages.

## 3. Layering & Ownership

- **Frontend**: `Page -> Component -> Hook -> API Client -> Shared Contracts`
- **Backend**: `Route -> Validation -> Controller -> Service -> Repository -> Model`
- **Worker**: `Job -> Service -> Repository / Storage Adapter`

## 4. Storage, Auth, File Lifecycle & Security Boundaries (Planned)

- **Metadata**: MongoDB Atlas via Mongoose (`backend` and `worker` only).
- **File Storage**: Authenticated Cloudinary assets (`backend` generates server-authorized access/upload policies; `worker` verifies deletion of originals, derived assets, previews, and caches).
- **Authentication**: MSG91 email OTP for shop operators with server-side shop membership authorization; unguessable private order tracking tokens for customers without accounts.
- **File Lifecycle**: Malware scan before operator access; single immutable expiry timestamp per order (default 24 hours from upload completion); editing/printing/saving never resets expiry; access, saves, prints, and active editors lock at expiry; worker deletes assets with retry and deletion verification (MongoDB TTL is never the sole enforcement mechanism).
- **Environment & Secrets**: Server secrets (`MONGODB_URI`, `CLOUDINARY_*`, `MSG91_*`, `SESSION_SECRET`) reside only in backend/worker environments and are never exposed to `NEXT_PUBLIC_*` frontend bundles.

## 5. Deployment Responsibilities (Planned)

- **Vercel**: Hosts `frontend` (Next.js App Router).
- **Render Web Service**: Hosts `backend` (Express 5 API + SSE).
- **Render Background Worker**: Hosts `worker` (malware scanning, expiry enforcement, cleanup retries).
- **Runtime Baseline**: Node.js 24 LTS pinned via `.node-version`, `.nvmrc`, and `package.json` `engines`.
