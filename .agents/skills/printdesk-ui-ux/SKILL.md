---
name: printdesk-ui-ux
description: Project-adaptive UI/UX and frontend engineering skill for PrintDesk. Use when designing, implementing, simplifying, or reviewing the QR storefront, order tracking, marketing site, auth, operator print queue, document preview/printing, photo editor, or platform admin console.
---

# PrintDesk Project-Adaptive Frontend Engineering

Design and engineer PrintDesk as a high-speed operational printing application—never as a generic marketplace, SaaS template, or decorative brochure. Optimize for operator throughput, customer upload simplicity, preview/print accuracy, compact information density, minimal clicks, and strict Single Source of Truth (SSOT).

## 1. Execution Workflow (Scope-Proportional)

Before modifying any UI, execute this focused discovery and delivery sequence:

1. **Understand the workflow & states:** Identify the exact user job (customer upload, tracking, operator queue/print, photo editing, shop settings, admin governance, or marketing/auth) and its normal, loading, empty, busy, offline, expired, unauthorized, and error-recovery states.
2. **Read canonical governance:** Check relevant sections of `AGENTS.md` (line budgets, boundaries, branding, SEO, request lifecycle, editor isolation) and `ARCHITECTURE.md` without repeating full-repo audits.
3. **Locate canonical owners first:** Inspect existing owners before creating anything new:
   - Shared contracts & rules: `packages/contracts/src/` (`API routes`, Zod schemas, `resolveOrderFileCapabilities`, `FILE_UPLOAD_POLICY`, `EDITOR_RESOURCE_LIMITS`, `OPERATOR_MENU_DEFINITIONS`, `PLATFORM_CONSOLE_TAB_DEFINITIONS`)
   - Pure editing & sheet math: `packages/editor-core/src/` and `packages/print-engine/src/`
   - Frontend transport & session: `frontend/src/lib/apiClient.ts`, `requestDedupe.ts`, `sessionStore.ts`, `env.ts`, `branding.ts`
   - Design tokens & primitives: `frontend/src/app/globals.css` (`@theme`) and `frontend/src/components/ui/`
4. **Reuse or upgrade the canonical owner:** Extend existing hooks, helpers, or UI primitives rather than adding parallel components, duplicate formatters, or local business logic.
5. **Verify within governance:** Satisfy `scripts/check-line-budget.sh` (`100` page shell / `150` hook / `150` UI component / `250` other), `scripts/lib/uiGovernance.mjs`, `eslint.config.mjs`, TypeScript, unit tests, production build, and Playwright viewport/a11y checks.

## 2. Design System & Advanced CSS Engineering

- **Tokens (`frontend/src/app/globals.css`):** Use `@theme` semantic variables (`--color-canvas`, `--color-surface`, `--color-surface-subtle`, `--color-text-*`, `--color-border-*`, `--color-accent*`, `--color-danger*`, `--color-success*`, `--color-warning*`, `--radius-*`, `--shadow-*`). Never hardcode HEX colors, arbitrary pixel overrides, or `!important` hacks outside approved domain exceptions (e.g., backdrop color presets).
- **Primitives (`frontend/src/components/ui/`):** Always use `Button`/`LinkButton`, `FormField`/`SelectField`/`TextareaField`/`CheckboxField`/`RadioGroupField`/`RangeField`, `Panel`, `DataTable`, `TabList`, `ActionMenu`, `ConfirmDialog`, `StatusBanner`, `StatusBadge`, `Skeleton*`, `EmptyState`, `ErrorStatePanel`, `WorkspaceTopNav`, `StickyActionFooter`, and `BrandAttributionFooter`.
- **Modern CSS where justified:**
  - Use CSS Grid and Flexbox with `min-w-0` and `truncate`/`break-words` so long customer filenames never force horizontal overflow.
  - Use dynamic viewport units (`dvh`) for full-height shells/drawers/dialogs, `env(safe-area-inset-bottom)` for mobile sticky bars, `clamp()` for responsive touch-safe handles, and `tabular-nums` for order IDs, countdowns, file sizes, and currency.
  - Use `overscroll-behavior: contain` on bounded modal/canvas scrollers (`dialog:modal`, zoomed canvas stages) so wheel/touch panning does not scroll the outer document.
  - Keep transitions purposeful and CSS-only; honor `@media (prefers-reduced-motion: reduce)`. Never add animation libraries or decorative motion.
  - Apply `@container` queries or logical properties (`margin-inline`, `padding-inline`) only where components adapt to varying parent widths (e.g., split-pane cards) and browser support is clean.

## 3. Layout, Scrolling & Information Density

- **Single primary CTA per state:** Name the concrete outcome (`Send files`, `Print Selected (N)`, `Save & Print`). Use `ActionMenu` or disclosures for secondary/infrequent commands; keep frequent operator actions immediately visible without repeating labels or status text.
- **Scrolling ownership:**
  - Use document scroll by default; bound independent workspace panes (`OrderDetailPanel`, `PhotoEditorInspector`, `PhotoStageViewport`) only when side-by-side scanning requires it.
  - Account for sticky header heights across breakpoints (`sm`, `md`, `lg`) so sticky sidebars/stages never slide beneath wrapped multi-row toolbars.
  - Keep bulk action bars (`StickyActionFooter`) reachable without forcing operators to scroll past 20+ file rows on desktop or mobile, while avoiding duplicate primary buttons.
  - On mobile transactional forms, keep `StickyActionFooter` keyboard-aware (auto-unstick when text inputs/soft keyboards open), preserve `16px` minimum input font size, `>=44px` tap targets, and scroll/focus the first invalid field into view.
  - Preserve queue scroll position and restore focus to the selected row on detail return or status updates.

## 4. PrintDesk Surface Rules

- **Customer QR Storefront & Tracking (`/s/[shopSlug]`, `/track/[token]`):** Single-column mobile-first flow inside `AppShell` (`footerVariant="customer"`). Show shop identity (`ShopStorefrontHeader`), dropzone + selected file list, real byte-based `TransferProgressBar`, partial-failure retry preserving valid inputs and completed uploads, and explicit download-consent checkbox (`downloadAuthorized`, unchecked by default). On tracking, lead with order number, status steps, expiry countdown, consent toggle, and early file deletion.
- **Operator Print Requests (`/dashboard`):** Queue-first layout inside `AppShell` (`contentWidth="wide"`). Keep header/navigation compact (`WorkspaceTopNav`, `ShopSwitcher`). Default queue to `RECEIVED`, reconcile live `EventSource` updates (`useOperatorOrderEvents`) with idle/visibility discipline, clear stale detail when the active queue empties, and gate file actions (`Open`, `Edit`, `Download`, `Print`) strictly via `resolveOrderFileCapabilities`. Never show disabled download locks when `downloadAuthorized` is false.
- **Document Preview & Direct Native Print:** Launch direct native iframe print (`nativePrintRunner.ts` / `useDirectOrderPrint`) without extra preview detours when printing from the queue/detail, keep `ProtectedDocumentPreviewDialog` watermark-free and memory-only (`blob:` URLs revoked on cleanup), never infer physical print completion from dialog close, and surface browser format limitations honestly (e.g., `HEIC`/`TIFF`).
- **Photo Editor (`LazyPhotoEditorWorkspace`):** Must stay strictly behind `next/dynamic` (`ssr: false`) with zero eager downloads or shared-barrel leaks into non-editor routes. Keep math in `@printdesk/editor-core` and `@printdesk/print-engine`. Maximize usable canvas area, use `AdjustmentWorkerPool` and on-demand MediaPipe models, support keyboard shortcuts safely (guarding text inputs/dialogs), lock and clear temporary buffers at `expiresAt`, and exclude all PrintDesk branding from exported 300 DPI sheets.
- **Platform Admin Console (`/admin`):** Render tabs via `getVisiblePlatformConsoleTabs` (`AdminConsoleView`), maintain strict tenant vs platform RBAC separation, and reuse `AdminTableCard`/`AdminFormModal`/`ConfirmDialog`.
- **Marketing & Auth (`/`, `/features`, `/how-it-works`, `/about`, `/faq`, `/login`, `/register`):** Use `MarketingShell` only for public marketing routes (`noindex` everywhere else). Render OTP auth immediately (`OtpAuthScreen`) without blocking on slow session probes.

## 5. Backend-Aware Frontend & Contract Symmetry

- Route every request through `frontend/src/lib/apiClient.ts` and `frontend/src/lib/api/*` (called from hooks, never directly from pages/components).
- Validate request payloads and API JSON responses against `packages/contracts` Zod schemas (`Schema.parse(...)` / `parseApiResponse`) without inventing duplicate frontend schemas or unsafe `any` casts.
- Respect `null` vs `undefined` contract semantics: never coerce omitted optional fields to `null`, preserve valid `0`/`false`/`""` values, and preserve explicit nullable fields.
- Keep `VALIDATED` (format/structure verified) distinct from `CLEAN` (external malware scan); never fabricate contact/legal defaults when `published` is false.

## 6. Verification & Honest Reporting

1. Run targeted static/unit/build checks for every change: `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm run test`, `npm run check:line-budget`, `npm run check:ssot`, `npm run check:hygiene`, `npm run check:unused`, `npm run check:duplicates`, `npm run check:secrets`, and `npm run build` for bundle verification.
2. Run Playwright responsive & axe-core suites (`frontend/e2e/ui-governance.spec.ts`, `ui-print-and-controls.spec.ts`, `ui-photo-editor-resources.spec.ts`) across narrow mobile (`320px`/`375px`), tablet (`768px`), desktop (`1024px`/`1280px`/`1440px`), and short landscape viewports.
3. **Never equate Chromium emulation with physical verification:** Explicitly report real Android Chrome, iPhone Safari, mobile soft-keyboard/safe-area, and physical USB/network printer calibration as unverified until tested on actual hardware.
