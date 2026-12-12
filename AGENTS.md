# PrintDesk Engineering & Governance Rules

## 1. Architecture & Single Source of Truth (SSOT)

- Audit existing code before modifying anything.
- Follow the centralized npm workspace architecture (`packages/contracts`, `frontend`, `backend`, `worker`).
- `packages/contracts` is the authoritative SSOT for shared Zod schemas, TypeScript types, API error shapes, status enums, pagination contracts, and constants.
- Never duplicate shared contracts or validation logic across `frontend`, `backend`, or `worker`.
- Keep server-only credentials, database models, authorization logic, and infrastructure clients out of `packages/contracts`.
- Maintain strict workspace boundaries:
  - Frontend: `Page -> Component -> Hook -> API Client -> Shared Contracts`
  - Backend: `Route -> Validation -> Controller -> Service -> Repository -> Model`
  - Worker: `Job -> Service -> Repository / Storage Adapter`
- Keep `ARCHITECTURE.md` synchronized with actual code.
- Never introduce parallel implementations, speculative features, or silent business-logic changes.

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

## 5. Git Workflow & Verification

- **One Task = One Branch = One Pull Request.**
- Use Conventional Commits and Conventional PR titles.
- Never commit directly to `main`, force push, or auto-merge.
- Run `npm run verify` before opening or updating a PR and report actual results honestly.
