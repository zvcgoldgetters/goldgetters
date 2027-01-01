# AGENTS.md

Repository guidance for coding agents working on Goldgetters. Keep this file focused on executable instructions and project-specific constraints.

## Project Overview

Goldgetters is a Next.js 16 application with a public frontend and an integrated Payload CMS admin/API surface.

- Runtime stack: Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, Payload CMS 3, SQLite.
- Package manager: npm. `package-lock.json` is committed; do not switch package managers.
- Node version: use the version pinned in `.nvmrc` for local development and CI; keep it within the installed Payload version's supported Node range.
- Path aliases: `@/*` points to the repository root; `@payload-config` points to `payload.config.ts`.
- Payload GraphQL is disabled.

## Key Directories

- `app/(frontend)/` - public App Router routes, root frontend layout, global CSS, icons, loading/error/not-found states.
- `app/(payload)/` - Payload admin integration and generated admin files.
- `components/ui/` - shadcn-style UI primitives.
- `components/goldgetters/` - project-specific design, layout, and site components.
- `components/` - legacy/shared components still used by routes.
- `components/navigation/` - site navigation data.
- `features/` - domain-vertical feature slices (for example `features/contact/` for contact form schema and mail/Turnstile integrations) owning feature views, Payload queries, schemas, and server actions.
- `lib/` - pure TypeScript domain calculations, formatting, and shared infrastructure (`lib/env/` over direct `process.env` reads, `lib/i18n/` for localized copy).
- `payload/collections/` - Payload collection definitions.
- `migrations/` - Payload migrations.
- `e2e/` - Playwright tests and page objects.

## Architecture and Import Boundaries

- `app/` stays thin: route entrypoints (`page.tsx`, `loading.tsx`), layouts, and metadata compose `features/`, `components/`, and `lib/` without embedding business math or raw query logic.
- `features/<domain>/` owns domain-specific views, Payload queries, schemas, and server actions; it may import from `components/` and `lib/`.
- `components/` stays domain-agnostic and reusable across features (`components/ui/` for stock shadcn primitives; `components/goldgetters/` for branded design, layout, and site components); do not import `features/` into `components/`.
- `lib/` stays React-free and UI-free (no JSX, React, Next, Payload, feature, or Tailwind/UI imports) so pure domain logic, formatting, and shared helpers can be tested independently. Put framework adapters in their owning feature or integration. Imports between features are allowed. ESLint enforces the main directory boundaries.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a local environment file:

   ```bash
   cp .env.example .env
   ```

3. Fill required `.env` values:
   - `PAYLOAD_SECRET` is required before Payload can load.
   - `PAYLOAD_SERVER_URL` sets the canonical HTTP(S) origin for Payload absolute URLs such as password-reset links.
   - `DATABASE_URI` defaults to `file:./payload.db` if omitted; `DATABASE_URL` is also accepted by `lib/env/server.ts`.
   - Contact email flow uses `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `CONTACT_EMAIL_TO`, and `CONTACT_EMAIL_FROM`.
   - Turnstile uses `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`.
   - Payload admin auto-login can use `PAYLOAD_AUTO_LOGIN_ENABLED`, `PAYLOAD_ADMIN_EMAIL`, and `PAYLOAD_ADMIN_PASSWORD` in development.
   - `DATABASE_AUTH_TOKEN` is optional for database providers that require it.

Do not commit real secrets or local database files.

## Common Commands

- Start development server: `npm run dev`
- Open app locally: `http://localhost:3000`
- Open Payload admin locally: `http://localhost:3000/admin`
- Production build with migrations: `npm run build`
- CI-equivalent build with migrations: `npm run ci`
- Start built app: `npm run start`
- Lint: `npm run lint`
- Format all supported files: `npm run format`
- Check formatting: `npm run format:check`
- Unit/integration tests: `npm run test`
- End-to-end tests: `npm run e2e`
- Run pending Payload migrations: `npm run migrate`
- Create a Payload migration: `npm run migrate:create`
- Roll back a Payload migration: `npm run migrate:down`

Local Payload development uses schema push against the default `payload.db`;
keep it separate from migration-managed databases. Do not run `npm run migrate`
against that local file and then start `npm run dev`. If schema push reports an
ambiguous column rename after a model change, preserve a backup, recreate the
empty local database, and let `npm run dev` push the current schema.

## Testing Instructions

- Vitest is configured in `vitest.config.ts` with `jsdom`, React plugin support, globals enabled, `@` alias support, and `passWithNoTests: true`.
- Run all Vitest tests with `npm run test`.
- Run a focused Vitest file or pattern with `npx vitest run <path-or-pattern>`.
- Playwright tests live in `e2e/` and use `playwright.config.ts`.
- Run all E2E tests with `npm run e2e`.
- Run a focused E2E file with `npx playwright test e2e/<file>.spec.ts`.
- Playwright starts the dev server with `NEXT_PUBLIC_TURNSTILE_SITE_KEY='' npm run dev` and reuses an existing `http://localhost:3000` server outside CI.
- Playwright projects cover Chromium, WebKit, Pixel 7, iPhone 14, and 320px mobile variants.
- Monocart coverage output goes to `monocart-report/`; do not hand-edit generated report files.
- Prefer Vitest for isolated logic and Playwright for routing, layout, responsive, theme, and contact-flow behavior.

## Code Style

- Use TypeScript and keep `strict` compatibility.
- Prefer Server Components in `app/(frontend)` routes; add Client Component boundaries only for state, effects, browser APIs, or event handlers.
- Reuse existing component primitives from `components/ui/` and `components/goldgetters/` before introducing new patterns.
- For shadcn-style additions, follow `components.json`: `new-york` style, RSC enabled, TypeScript, lucide icons, and aliases under `@/components`, `@/components/ui`, and `@/components/ui/utils` for class merging.
- Tailwind CSS 4 is wired through PostCSS; global styles live at `app/(frontend)/globals.css`.
- Use `lib/env/server.ts` and `lib/env/client.ts` for environment access.
- Keep code and prose ASCII unless the touched file already uses non-ASCII content for a reason.
- Prettier config uses single quotes, trailing commas, and LF endings.
- ESLint extends the project base config plus Next core-web-vitals and TypeScript rules. Do not silence rules without a narrow reason.

## UI and Styling

Use atomic design principles for composition while keeping the existing
directories. Prefer shadcn primitives and their standard variants. Define shared
colors, borders, radii and shadows through semantic theme tokens in
`app/(frontend)/globals.css`. Keep custom classes for layout, responsive
behavior and distinctive visuals that the theme cannot express.

Feature components must not set `className` props. Compose shared components
from `components/goldgetters/design/` and `components/goldgetters/layout/` using
their semantic props. Add reusable styling there when needed. ESLint enforces
this boundary for feature TSX files.

- Keep `components/ui/*` as standard shadcn/ui primitives. Their internal primitive classes are fine; do not add Goldgetters-specific brand overrides or variants there.
- Keep Goldgetters-specific styling, variants, `className`, and inline `style` props in `components/goldgetters/design/*`. Put structural layout wrappers in `design/*` or `layout/*`, rather than adding ad-hoc overrides. ESLint rejects JSX `className` and `style` props in `components/goldgetters/site/*`; those components should compose design and layout components. Feature-specific sections belong in their owning feature.

## Payload and Admin Notes

- Review `payload.config.ts` and relevant files in `payload/collections/` for Payload changes.
- `payload.config.ts` is the source of truth for admin configuration, collections, editor, database adapter, and generated Payload types.
- `app/(payload)/admin/importMap.*` and `app/(payload)/layout.tsx` are generated/integration files. Prefer changing Payload config or collection source files instead of editing generated output directly.
- Schema or content model changes require a migration in `migrations/`.
- After creating or editing migrations, run `npm run migrate` against the intended local database.
- Payload types are emitted to `payload-types.ts`; avoid manual edits unless there is no generator-backed alternative.
- Use Payload's native `slugField({ useAsSlug })` helper for generated slugs. It adds a `generateSlug` field and therefore requires a matching migration; test both the field configuration and runtime slug generation.
- Keep domain lifecycle fields such as player, match, and booking `status` separate from Payload publication state. Add `versions: { drafts: true }` only when an editorial draft workflow is explicitly in scope.
- Treat `payload migrate:create` output as a draft: inspect both the SQL and snapshot, and verify that the migration is incremental when earlier migration snapshots are partial or predefined.
- Test collection access with the Local API, `overrideAccess: false`, a temporary SQLite database, and the real migration batch. Use REST E2E coverage for public/private endpoint behavior and collection registration.

## Drupal Migration Notes

- The durable migration specification lives in `docs/migration/README.md` and its linked documents.
- Keep Drupal as the source of truth until the documented cutover; imports must be repeatable and non-destructive by default.
- Preserve stable Drupal source identifiers and produce dry-run/reconciliation reports for importer changes.
- Do not commit Drupal SQL/files exports, credentials, password hashes, invitation tokens, local filesystem paths, or other sensitive source data.
- Treat `docs/migration/roadmap.md` as the milestone backlog and GitHub issues as the execution tracker.
- Do not recreate the generic Drupal Views engine; implement selected public Views as purpose-built Payload queries and frontend components.
- RSVP changes must preserve secure invitation links, player/member access, organizer dashboards, role restrictions, and private response data.
- Schema and importer changes require appropriate tests and migrations; update the migration documentation when a decision or scope changes.

## CI and Quality Gates

CI runs on pushes and pull requests targeting `main`.

- Install: `npm ci`
- Lint: `npm run lint`
- Format check: `npm run format:check`
- Tests: `npm run test`
- E2E: `npm run e2e` on pull requests, with Playwright browser installation and Monocart report upload.

Before handoff, run the narrowest meaningful checks first, then broader checks as risk increases:

1. `npm run lint`
2. `npm run test` when logic, validation, utilities, or component behavior changes.
3. `npm run e2e` when routes, navigation, responsive UI, contact flow, theme behavior, or Payload integration changes.
4. `npm run format` before final handoff.

If a check cannot be run, document the reason and the risk.

## Security and Environment Rules

- Never hardcode secrets, SMTP credentials, Turnstile secrets, Payload secrets, or database tokens.
- Keep public environment values limited to `NEXT_PUBLIC_*` variables.
- Treat contact form, mailer, Turnstile, and Payload auth changes as security-sensitive.
- Preserve server-only boundaries for `features/contact/server/*` and `lib/env/server.ts`.

## Agent Workflow

1. Identify whether the change affects frontend routes, shared components, contact flow, Payload schema/admin, tests, or CI.
2. Read the closest existing implementation before editing and follow its style.
3. Keep changes scoped; avoid opportunistic refactors.
4. Add or update tests for changed behavior.
5. Include migrations for Payload schema/content model changes.
6. Run relevant checks and formatting.
7. Summarize changed files, commands run, and any limitations.

## PR and Commit Guidance

- Use conventional commit format when committing.
- Keep PRs focused on one coherent change.
- PR descriptions should mention user-facing behavior, Payload migrations, environment changes, and validation performed.
- Do not rely on Husky alone. The pre-commit hook runs `npx lint-staged`, which primarily formats staged files.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
