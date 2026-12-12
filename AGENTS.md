# PrintDesk Engineering & Governance Rules

## 1. Architecture & Single Source of Truth (SSOT)

- Audit existing code before modifying anything.
- Follow the centralized npm workspace architecture (`packages/contracts`, `packages/server-core`, `frontend`, `backend`, `worker`, plus `packages/editor-core` and `packages/print-engine` only when those features are implemented).
- `packages/contracts` is the authoritative SSOT for every shared API route path, HTTP method, DTO, request, response, Zod schema, TypeScript type, validation, API error shape, status enum, pagination contract, constant, and shared business rule.
- Frontend, backend, and worker must consume authoritative shared contracts without independently redefining or duplicating contracts or validation logic.
- Centralize reusable server-only infrastructure (env parsing, logging, error mapping, DB lifecycle, storage and email adapters) in `packages/server-core`. Keep server-only credentials, database models, authorization logic, and infrastructure clients out of `packages/contracts` and `frontend`.
- Centralize reusable editing and printing calculations in `packages/editor-core` and `packages/print-engine` when those features are implemented.
- Centralize frontend API clients, hooks, UI components, design tokens, forms, tables, dialogs, navigation, and env parsing (`frontend/src/lib/env.ts`); never access provider SDKs, scattered API URLs, or raw `fetch` from frontend pages/components.
- Centralize backend routes, controllers, services, repositories, middleware, and database access.
- Maintain strict workspace boundaries:
  - Frontend: `Page -> Component -> Hook -> API Client -> Shared Contracts`
  - Backend: `Route -> Validation -> Controller -> Service -> Repository -> Model`
  - Worker: `Job -> Service -> Repository / Storage Adapter`
- Read `process.env` only in centralized env modules (`packages/server-core/src/env.ts`, `frontend/src/lib/env.ts`).
- Keep `ARCHITECTURE.md` synchronized with actual code.
- Never introduce parallel implementations, unnecessary abstractions, speculative packages/features, hardcoded configuration, or silent business-logic changes.

## 2. Mandatory Line Budgets (Zero-Baseline Permanent Lock)

Limits are centrally defined in `scripts/governance.config.json` and enforced by `scripts/check-line-budget.sh`:

| File Category          | Max Lines |
| ---------------------- | --------: |
| Page Shells            |       100 |
| Custom Hooks           |       150 |
| UI Components          |       150 |
| Backend Handlers       |       200 |
| All Other Source Files |       250 |

- Applies to all source files including colocated components and hooks.
- Never bypass limits via artificial file splitting, formatting tricks, relocation, renaming, or unjustified exclusions.
- Exceptions require explicit owner approval as a governance change.

## 3. Repository Hygiene & Implementation Discipline

Strictly prohibited:

- Hardcoded credentials, tokens, or committed `.env` files
- Scattered or duplicated business constants and validation
- Dummy production data, placeholder APIs, or fake workers
- Alien, zombie, dead, orphaned, or duplicate code
- Unused imports, variables, exports, dependencies, or assets
- Unnecessary fallback logic, temporary workarounds, or unrelated refactoring
- Suppressing quality checks (`eslint-disable`, `@ts-ignore`, `@ts-nocheck`, `continue-on-error`)
- Unnecessary comments or duplicate documentation

Manual review remains required for semantic correctness, business-logic compliance, artificial file splitting, and UI/UX quality where automated tools cannot judge intent.

## 4. Mandatory UI/UX Standards

- Mobile-first customer storefront; desktop-first operator dashboard and editor; responsive tablet support.
- Accessible keyboard navigation, contrast, focus states, and touch targets.
- Centralized design tokens (typography, colors, spacing) and reusable primitives (buttons, inputs, tables, dialogs, navigation).
- Clear visual hierarchy and simple, meaningful English.
- Consistent loading, empty, and error states.
- Prevent horizontal overflow, overlapping elements, and misalignment.
- Avoid generic repetitive cards, unnecessary badges/pills/icons/emojis, excessive headings/descriptions, and repeated information.
- Lazy-load heavy editor libraries; never load operator editor bundles on customer upload pages.
- Maintain three independent presentation layouts (Public Marketing Website, Customer QR Storefront, Authenticated Operator/Editor Workspace); never show marketing navigation inside storefronts, dashboards, or editors.
- Render centralized PrintDesk branding and `Powered by Palnadu.dev` attribution (`https://palnadu.dev` with `rel="noopener noreferrer"` and `referrerPolicy="no-referrer"`) across all application interfaces—marketing (`marketing`), customer storefront/confirmation/tracking (`customer`), auth, operator dashboard, shop/staff management, printing workspace, and future photo editor (`workspace`, compact bar inside existing workspace chrome without shrinking editing canvas or overlapping `StickyActionFooter`/keyboard controls)—via `frontend/src/lib/branding.ts` and `BrandAttributionFooter` only, with zero duplicate components, hardcoded attribution strings, or extra network requests/scripts.
- Strictly exclude all branding and watermarks from customer outputs: printed documents, original uploaded files, exported PDFs, printed photos, and generated passport photo sheets. Never apply watermarks to customer content.

## 5. Permanent SEO, AEO, GEO & Indexing Rules

- Centralize SEO metadata, canonical origins, public route registry, FAQ/AEO content, sitemap generation, robots directives, and structured data inside `frontend/src/lib/seo/` and `frontend/src/lib/site/`.
- Use `NEXT_PUBLIC_APP_URL` (`https://printdesk.palnadu.dev` in production) solely for public canonicals, sitemaps, and metadata; never expose backend API origins as canonicals or fabricate ratings, pricing, addresses, contacts, or `lastmod` timestamps.
- Enable indexing strictly on eligible published public pages in production (`/` and published informational routes). Default `/login`, `/register`, `/dashboard`, `/s/{shopSlug}`, uploads, tracking tokens, editors, print previews, APIs, and preview/dev deployments to `noindex`.
- Never expose customer names, filenames, document contents, order metadata, tracking tokens, or signed URLs in metadata, sitemaps, structured data, or analytics.

## 6. Git Workflow & Verification

- **One Task = One Branch = One Pull Request.**
- Use Conventional Commits and Conventional PR titles.
- Never commit directly to `main`, force push, or auto-merge.
- Run `npm run verify` before opening or updating a PR and report actual results honestly.
- Complete centralization verification within every phase before merge; never postpone centralization to a future phase.

## 7. Permanent Development Continuity

- Treat `REQUIREMENTS.md`, `ARCHITECTURE.md`, `AGENTS.md`, Git history, and merged PRs as authoritative context.
- Before starting any phase: inspect only relevant deltas against the latest baseline; classify completed, pending, deferred, and superseded scope; reuse existing contracts and infrastructure; verify frontend, backend, worker, and database compatibility; maintain single authoritative owners; preserve the full customer-to-operator workflow; track deferred decisions; never repeat verified work or reintroduce superseded requirements (such as PDF editing or Cloudinary) or re-ask granted approvals.
- Update existing docs only where real gaps exist; never create duplicate tracking files.
- Proceed directly with authorized implementation using targeted inspection without creating separate audit, planning, or review phases, stopping between routine steps, or repeating settled architecture/provider explanations.
- Resolve routine corrections inside the active task branch and PR rather than opening separate PRs; run targeted checks during edits and `npm run verify` cleanly before PR completion without redundant builds or CI reruns.
- Ask only for genuinely unresolved business decisions, execute implementation through CI verification continuously, and merge only when explicitly authorized.
- Before closing any phase, report completed scope, verification evidence, remaining gaps, deferred decisions, and the next dependent phase.

## 8. Frontend Request Lifecycle & Optimization

- Route every frontend HTTP call through `frontend/src/lib/apiClient.ts` and shared routes/DTOs in `packages/contracts`.
- Maintain one authoritative client auth session store (`frontend/src/lib/sessionStore.ts`); never issue independent session checks from desktop/mobile or hidden components.
- Never run uncontrolled polling, timer-triggered API calls for local countdowns, or per-keystroke network requests.
- Guard mutations against duplicate concurrent submissions, cancel obsolete reads via `AbortSignal` without surfacing abort errors, and reuse authoritative mutation responses instead of unconditional full refreshes.
- Deduplicate only equivalent safe in-flight `GET` requests keyed by auth/shop context; never cache private customer files, signed URLs, tracking tokens, or auth secrets, and always preserve server-side authorization and idempotency.

## 9. Application Performance, UI States & Validation

- Optimize page speed and responsive layout stability across mobile and desktop viewports; lazy-load heavy operator/editor bundles only where needed, and avoid unnecessary mount/rerender requests.
- Use centralized UI primitives for loading, empty, ready, validating, uploading, submitting, processing, success, partial-success, cancelled, offline, timeout, expired, unauthorized, forbidden, and service-unavailable states rather than bespoke ad-hoc or contradictory state indicators.
- Use the shared responsive `StickyActionFooter` with one authoritative primary submit/action CTA per workflow state on applicable mobile transactional workflows (never on informational pages, never duplicating the same CTA in page and footer, preserving native `<form>` Enter-key submission, safe-area insets, and soft-keyboard visibility without footer/content overlap).
- Compute overall transfer progress strictly from real transferred bytes and total bytes (or render an accessible indeterminate indicator when unavailable), throttling UI updates without extra requests or simulated percentages.
- Validate inputs with shared Zod schemas (`packages/contracts`) on the client for accessible inline field-level errors while keeping backend/service validation authoritative; focus and scroll the first invalid field cleanly above mobile keyboards/footers and preserve valid Unicode input.
- Handle network errors, timeouts, offline transitions, expired grants, and intentional cancellations cleanly without reporting cancellation as failure; preserve valid form inputs and completed uploads, prevent duplicate concurrent submissions/requests, distinguish accepted submission from pending background scanning, and support partial upload recovery.
- Present clear, sanitized customer-facing messages without leaking stack traces, storage keys, credentials, or internal configuration details.
- Cover state transitions, single-CTA rules, accurate progress, field validation, partial-failure/retry recovery, duplicate submission guards, and sanitization with applicable automated regression tests.

## 10. Advanced Editor Performance & Resource Isolation

- Keep editor components, Konva/Canvas, Web Workers, WebAssembly, and AI models strictly isolated from public marketing, auth, customer storefront/tracking, operator dashboard, shop management, PDF preview/printing, and direct original-image printing; never import, prefetch, preload, or transitively bundle editor modules via shared barrels on non-editor routes.
- Load capabilities lazily on demand (core editor on open; face detection, background removal, advanced enhancement, and full-res output generation only when invoked); evaluate bundle weight, licensing, browser support, RAM, and execution speed before adopting any dependency.
- Prefer browser-native processing (`Canvas`, `OffscreenCanvas`, Web Workers, WASM/GPU acceleration where helpful) off the main UI thread with lightweight fallbacks, cancellable jobs, and non-blocking navigation/controls.
- Operate on lightweight previews during interactive editing; decode full-resolution assets only when required under bounded concurrency and explicit decoded dimension/pixel caps; reuse shared source assets across duplicates without redundant full-resolution buffers or Base64 conversions; enforce bounded undo/redo history; dispose bitmaps, canvases, object URLs, idle workers, AI models, listeners, and timers on close without cross-session memory growth.
- Execute selection, crop, resize, rotation, flip, color adjustments, undo/redo, copy/paste, duplicate, zoom/pan, arrangement, snapping, paper-size changes, and local countdowns offline-in-memory with zero backend calls or repeated source fetches once assets load; persist only lightweight non-destructive instructions, generating full-resolution output on demand.
- Never persist private customer images in `localStorage`, `IndexedDB`, Service Worker caches, or browser storage; on `expiresAt` (never extended by editing), lock active editors, cancel pending jobs, block saves/prints, and clear all temporary image resources.
- Preserve centralized ownership (`packages/contracts`, pure `packages/editor-core`, pure `packages/print-engine`, `frontend` orchestration, `packages/server-core`) and verify future editor implementations using measured production builds (before/after non-editor bundle diffs, zero off-route editor requests, startup/interaction responsiveness, 20-image batch and low-memory runs, repeated open/close memory stability, cancellation, physical print accuracy, and automated bundle/regression gates; never claim zero impact without measurement).
