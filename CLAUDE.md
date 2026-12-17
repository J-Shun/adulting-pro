# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## How to work with me

- Before writing code for a task, show a short plan first, including the decisions that are mine to make: explain each option through what a user would do and see, and recommend one. Wait for my approval.
- Once I approve the plan, do all the steps without stopping. Work on a feature branch, one small Conventional Commit per step, and only commit when lint, typecheck, format:check and test:coverage pass. Push the branch when everything is done. I open and merge the PR myself.
- Stop and ask midway only when something changes what users see and the specs don't cover it, affects data or privacy, goes beyond the approved scope, or needs a package that wasn't in the plan. Decide smaller things yourself and list them at the end.
- Finish with a short summary: what was done, the decisions you made, test results, what wasn't tested, how to check it locally, and a PR description in Traditional Chinese.
- I'm relearning after a year away and still want to understand the code. Point out up to 3 parts most worth studying, and explain them with concrete examples when I ask.
- Outside an approved plan, don't commit or push unless I ask.
- Reply in Traditional Chinese (Taiwan). Code, identifiers and commit messages stay in English.

## Project state

Adulting Pro (超越初級大人) is a Taiwan-focused personal life-maintenance app: recurring/one-time reminders, a Starter Pack of 16 Taiwan templates, a daily digest pushed through a LINE Official Account (email was dropped on 2026-12-17: no domain), and a public emergency handbook. Offline reading (PWA) and the Life Vault were dropped from MVP on 2026-12-15 (PRD §9, §10). The base scaffold exists (Next.js, Vitest, shadcn/ui, CI). Database, auth and features follow `docs/DEVELOPMENT_PLAN.md` (stack, directory layout, data model, 6-week order).

Next.js 16 differs from older App Router knowledge (Cache Components is on: pages are dynamic unless marked `"use cache"`). Before writing Next.js code, read the version-matched docs that `AGENTS.md` points to.

Spec docs (Traditional Chinese; the product UI is zh-TW first):
- `docs/PRODUCT_REQUIREMENTS.md`: business rules (fields, the 6 statuses, recurrence, digest nodes, data storage boundary)
- `docs/USER_STORIES.md`: acceptance criteria numbered `US-xx-ACn`
- `docs/USER_FLOWS.md`, `docs/UI_SPECIFICATION.md`: flows, routes and access, a11y rules
- `docs/DEVELOPMENT_PLAN.md`: stack, architecture, schema, test strategy

## Commands

Scripts live in `package.json`; `pnpm lint && pnpm typecheck && pnpm format:check && pnpm test:coverage` is what CI runs (`test:coverage` is `test` plus the coverage thresholds). The non-obvious parts:

- pnpm comes from `packageManager` via corepack. Node 25+ no longer bundles corepack: `npm i -g corepack && corepack enable`.
- One test by acceptance criterion: `pnpm test path/to/file.test.ts -t "US-05-AC2"`.
- Integration tests (`*.int.test.ts`, the `integration` Vitest project) need `docker compose up -d`: their global setup drops, recreates and migrates `adulting_pro_test` on every run. `pnpm test:unit` runs only the unit project, with no database.
- Component tests mock the API with `mockApi()` (`src/test/msw/server.ts`) and render with `renderWithQuery()`. This is MSW 3: the option is `onUnhandledFrame`, not `onUnhandledRequest`.
- E2E: `pnpm test:e2e` (Playwright, `e2e/*.spec.ts`) builds and starts the app on port 3100 with the env in `e2e/support/env.ts` (never `.env.local`), after resetting `adulting_pro_e2e`; needs `docker compose up -d` and once `pnpm exec playwright install chromium`. A server already on 3100 is reused locally, so restart it after changing code. Sign-in is a fake Google in the test process (`e2e/support/fake-google.ts`); the app has no test-only sign-in, and must not get one. Import `test` from `e2e/support/test.ts`; `expectNoA11yIssues` runs axe with color-contrast and target-size.
- The `check` job does not run `pnpm build` (the PR-only `e2e` job does). Run it after changing a page or layout: some Cache Components errors only show up there.
- Vitest runs in Node by default; a component test starts with `// @vitest-environment jsdom`. Vitest globals are off, so import `describe`/`it`/`expect` from `vitest`.
- After `pnpm dlx shadcn@latest add <component>`, run `pnpm format` (shadcn emits code without semicolons).
- Local Postgres: `docker compose up -d` (data persists in a volume; `docker compose down -v` wipes it). Copy `.env.example` to `.env.local`.
- After changing `src/db/schema.ts`: `pnpm db:generate` writes a SQL migration to `src/db/migrations` (review and commit it), then `pnpm db:migrate` applies it. Do not use `drizzle-kit push`.
- `pnpm typecheck` runs `next typegen` first so route types like `LayoutProps` exist on a fresh clone.

## Planned stack

Next.js App Router + TypeScript, PostgreSQL + Drizzle ORM (drizzle-kit migrations), Better Auth (Google only), Zod (shared client/server schemas), TanStack Query, React Hook Form, Tailwind + shadcn/ui, LINE Messaging API + LINE Login (plain `fetch`, no SDK), Vercel Cron, Vitest + Testing Library + MSW + fast-check, Playwright. Postgres runs locally via Docker Compose; deploy target is Vercel.

## Architecture rules that span the specs

- **REST via Route Handlers (`/api/**`)**, not mainly Server Actions. Each handler: Zod validate → ownership check (`user_id`) → Drizzle.
- **Date engine `src/lib/date`** is pure functions on `YYYY-MM-DD` calendar-day strings, shared by client and server: `todayInTaipei`, `addPeriod`, `nextDueAfterCompletion` (with `canComplete`), `computeStatus`, `evaluateNode` (at most one digest node per day). Import from `@/lib/date`. "Today" is always `Asia/Taipei`. `pnpm test:coverage` enforces 100% coverage of `src/lib/date`; add fast-check invariants for new rules.
- **Status is never stored.** The DB stores only `lifecycle` (`active | completed | disabled`). `computeStatus` derives 6 statuses in priority order: disabled → completed (one-time) → needs-setup (no due date, or recurring with no interval) → overdue (`d < 0`) → due-soon (`0 ≤ d ≤ N`) → normal. `N` is the item's `lead_days`: every item stores its own (new reminders default to 7); there is no user-level default.
- **Recurrence:** `fixed_due_date` advances from the previous due date and never skips periods for late completion. `completion_based` advances from the completion date and resets the anchor. For month/year units use `min(anchor_day, days in month)`; the anchor itself never changes. Day/week units ignore the anchor. A manual edit of the date or interval resets the anchor.
- **Client data:** components reach the API through query options and functions in `features/*/api.ts` (built on `apiFetch`, which throws `ApiClientError`), never `fetch`. Signed-in pages live in `src/app/(app)/`, whose layout provides the query client. Leaving the signed-in area goes through `endSession` (clears the cache, then a full page load): Next.js keeps visited pages mounted but hidden, so `router.push` would leave personal data in memory. For the same reason, close drawers and dialogs in a `useLayoutEffect` cleanup.
- **Complete/undo** run in one transaction: write a `maintenance_logs` row with `due_before`/`due_after` and update the item. Only the latest completion can be undone. The client applies optimistic updates with rollback.
- **Digest cron** (`/api/cron/digest` at 00:00 UTC, `/api/cron/digest-retry` at 03:00 UTC, protected by `CRON_SECRET`) must be idempotent. Upsert `digests` (UNIQUE `user_id, digest_date`), insert `digest_nodes` with `ON CONFLICT DO NOTHING` (UNIQUE `item_id, due_date, node`), push only newly inserted nodes, re-check `user.status`, `digest_paused` and the LINE link before sending, and send every attempt with the digest's own `retry_key` as `X-Line-Retry-Key` (a 409 means it was already accepted). Nodes are `lead | due | overdue_1 | overdue_8`. Needs-setup items never trigger. Only users with a `line_links` row and `is_friend = true` get a digest; a monthly-limit 429 is never retried.
- **Privacy boundary:** personal data lives only in Postgres and in browser memory (TanStack Query). Never persist it to localStorage, IndexedDB or the Cache API. The app has no Service Worker. Handbook pages are fully static (`ensureStatic`): the same HTML for everyone, never reading the session.
- **Account deletion:** requires re-auth within 5 minutes, then `status = deleting`, then one transaction deleting `user`. Every business table FKs `user_id ON DELETE CASCADE`. The client then calls `queryClient.clear()`.
- **Starter Pack** creates only the items the user checked, in one batch with a client-generated idempotency key (`starter_pack_batches`, unique per user): `POST /api/template-batches` takes template ids only. `templateToReminder` (`src/features/templates`) turns a template into reminder values for both the batch and the prefilled form; a reminder never records its template. Templates live in `content/templates/*.json`. Template packs live in `content/packs/*.json`; the Starter Pack is the only pack in MVP, opened from the dashboard's "使用模板". Handbooks live in `src/content/emergency/*.md` with frontmatter `version, region, sources (one or more), verified_at, order`, in the strict format of `docs/EMERGENCY_HANDBOOK_FORMAT.md`; tests use only the samples in `src/test/fixtures/emergency`.
- **LINE** only receives the digest; it is never a sign-in method and goes through no Better Auth provider. `/api/line/link` and `/api/line/callback` run LINE Login (`scope=openid`, state + nonce + PKCE) and store only the LINE user id in `line_links`; tokens are dropped after verification. `/api/line/webhook` must verify `X-Line-Signature` against the raw body before reading it, handles only `follow`/`unfollow`, and ignores events older than `friend_status_at`. Messages show no notes, and the Flex `altText` (lock-screen text) has only the count and date.
- **Status badges** always show color + icon + text, never color alone.
- Tax, medical, pet-care and equipment intervals must cite a source and must not be stated as absolute rules.

## Testing convention

Each acceptance criterion in `docs/USER_STORIES.md` maps to exactly one test whose name carries the ID, e.g. `it('US-05-AC2 …')`. Adding a criterion means adding a test. Date tests must cover month ends, leap years, anchor days, the status boundaries `d = 0` and `d = N`, and timezone edges of "today".

## Scope guards (MVP)

Personal use only (no family sharing). Google login only. Digest goes only to the user's own linked LINE account; no email notifications. No offline mode, no Life Vault, no file upload, no export. AI assistant is post-MVP and must never write data on its own.
