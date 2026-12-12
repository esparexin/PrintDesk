# PrintDesk

Browser-based printing platform for local printing, photocopy, and photo printing shops.

## Supported Environment

- **Node.js**: `24.x` LTS (pinned in `.node-version` and `.nvmrc`)
- **Package Manager**: `npm` workspaces (`>= 10.0.0`)

## Installation

```bash
npm ci
```

## Available Commands

| Command                     | Description                                                             |
| --------------------------- | ----------------------------------------------------------------------- |
| `npm run dev:frontend`      | Start Next.js frontend dev server                                       |
| `npm run dev:backend`       | Start Express backend in watch mode                                     |
| `npm run dev:worker`        | Start worker entrypoint in watch mode                                   |
| `npm run build`             | Build `@printdesk/contracts` and all workspaces                         |
| `npm run typecheck`         | Run strict TypeScript type-checking across workspaces                   |
| `npm run test`              | Run Vitest unit tests                                                   |
| `npm run lint`              | Run ESLint across the repository                                        |
| `npm run format:check`      | Verify Prettier formatting                                              |
| `npm run check:line-budget` | Enforce zero-baseline file line budgets                                 |
| `npm run check:ssot`        | Validate shared contract and workspace boundaries                       |
| `npm run check:hygiene`     | Run repository hygiene checks                                           |
| `npm run check:unused`      | Detect unused files, exports, and dependencies (`knip`)                 |
| `npm run check:duplicates`  | Detect duplicate code (`jscpd`)                                         |
| `npm run check:secrets`     | Scan repository for leaked secrets (`secretlint`)                       |
| `npm run verify`            | Run all formatting, lint, typecheck, test, build, and governance checks |

## Environment Configuration

Copy `.env.example` to a Git-ignored root `.env` file when running local integrations (`backend` and `worker` auto-load root `.env` in `NODE_ENV=development` without overriding existing environment variables). Never commit `.env` files or expose server secrets (`MONGODB_URI`, `AWS_*`, `S3_*`, `MSG91_*`, `SESSION_SECRET`) to `NEXT_PUBLIC_*` variables. Live credentials are not required for `npm run build`, `npm run test`, or `npm run verify`.

## Contribution Workflow

1. Follow `AGENTS.md`: **One Task = One Branch = One Pull Request**.
2. Use Conventional Commits and Conventional PR titles.
3. Run `npm run verify` locally before opening or updating a PR.
4. Complete all sections in `.github/PULL_REQUEST_TEMPLATE.md`.
