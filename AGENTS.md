# AGENTS.md — `StageManifest` Workspace Guide

Operational rules and invariants for coding agents working in `StageManifest`. Read [docs/design/implementation-plan.md](docs/design/implementation-plan.md) before modifying domain, server, or UI code.

## Commands

- **Build web app:** `npm run build` (alias for `npm run build:app`)
- **Local `stagebus` co-development:** `LOCAL_STAGEBUS=../stagebus npm --workspace @stagemanifest/app run dev` (via `sbusLocalDevPlugin`)
- **Typecheck all workspaces & tools:** `npm run typecheck`
- **Lint & architectural DAG checks:** `npm run lint`
- **Check / apply Prettier formatting:** `npm run format:check` / `npm run format`
- **Run all unit & integration tests:** `npm test`
- **Run Playwright E2E tests:** `npm run test:e2e`
- **Embedded `WebStagePlot` & `WebSpeakerSim` co-development & E2E/docs:** Set `STAGEPLOT_APP_URL` (full origin, e.g. `http://127.0.0.1:5174`, defaulting to `''` when unset) and/or `SPEAKERSIM_APP_URL` (full origin, e.g. `http://127.0.0.1:5175`, defaulting to `''` when unset) to enable dynamic dual-origin `frame-src` CSP (`frame-src 'self' <origins>`), the Event Detail **Stage Plot & Patch** / **Acoustic Sim** tabs (`<sm-event-embedded-doc-host>`), and live `<sm-model-acoustics-card>` (`?view=speaker-card`) previews. Optionally set `WEBSTAGEPLOT_DIR` (defaults to sibling `../WebStagePlot` when present on disk) so `two-origin-stageplot.spec.ts`, `npm run docs:screenshots`, and `npm run docs:cujs` auto-spawn a real `WebStagePlot` Vite server when `STAGEPLOT_APP_URL` is unset.
- **Run a single workspace project's tests:** `npx vitest run --project <name>` (`@stagemanifest/core`, `@stagemanifest/snipeit-import`, etc.)
- **Validate docs links & images:** `npm run docs:check`
- **Regenerate user guide screenshots:** `npm run docs:screenshots`
- **Verify all CUJs, regenerate local Retina screenshots (`docs/cujs/images/` is gitignored), and re-render `docs/cujs/*.md`:** `npm run docs:cujs` (or `npm run docs:cujs:render` for Markdown-only regeneration)
- **Verify lossless Snipe-IT backup import:** `npm run verify:snipeit -- <path-to-backup.zip>`

## Strict Package Dependency DAG

Imports flow strictly top-down with **zero circular dependencies**:

1. **Zero-DOM / Worker & Node-Safe Core (no `lit`, no `node:*`):**
   - `@stagemanifest/core` (depends only on `stagebus/contracts/*` & `stagebus/utils`)
   - `@stagemanifest/snipeit-import` (depends only on `@stagemanifest/core`)
   - `@stagemanifest/state` (depends only on `@stagemanifest/core` & `stagebus/state`; IndexedDB via `IdbRepository` preserves `'memory'` fallback for Node tests; `AppStateStore` owns a private `StageManifestClient` and exposes domain facades `auth`, `taxonomy`, `catalog`, `units`, `events`, `enrichment`, `shares`)
   - `@stagemanifest/pwa` (`./client`, `./sw`, `./vite` entrypoints; depends only on `stagebus/pwa/*`)
2. **Node-Only Backend & Agent Tooling (never imported by browser bundles):**
   - `@stagemanifest/server` (depends only on `@stagemanifest/core`, `@stagemanifest/snipeit-import`, plus pure-TS server stack: `zod`, `hono`, `@hono/node-server`, `drizzle-orm` — zero native C++ addons, Node 26 `node:sqlite` + `node:crypto` + `node:net` built-ins; route handlers live in `src/routes/`, Zod DTO schemas including `http/schemas-acoustics.ts` live in `src/http/`, query/guard services in `src/services/`, and HTTP integration tests in `tests/`)
   - `@stagemanifest/mcp` (depends only on `@stagemanifest/core` + `@modelcontextprotocol/sdk`)
3. **Browser Rendering & UI Layer (`lit` + `stagebus/{ui,define,state,utils}`):**
   - `@stagemanifest/ui` (depends on `lit`, `@stagemanifest/core`, `stagebus/ui/*`, `stagebus/define/*`; element class modules `src/sm-*.ts` stay side-effect-free while `src/define/<tag>.ts` performs guarded `customElements.define()`)
   - `app` (StageManifest PWA; depends on `lit`, `stagebus/*`, `@stagemanifest/core`, `@stagemanifest/state`, `@stagemanifest/ui/define/*`, `@stagemanifest/ui/styles`, `@stagemanifest/pwa`; bare `@stagemanifest/ui` imports are banned in `app/`)

## App Layout (`app/src/`)

- `shell/` — Boot orchestration (`boot-app.ts`), root `<sm-app>` shell (`sm-app.ts`), grouped navigation sidebar & mobile drawer (`<sm-app-nav>`), nav config (`nav-config.ts`), and lazy help modal (`app-help-modal.ts`).
- `routing/` — URL parser, `navigateTo()` / `replaceRoute()`, link click interceptor (`router.ts`), `RouteLoaderController` (`route-controller.ts`), and the sole top-level view lazy loader table (`routes.ts`). Must not import from `shell/` or statically from `features/`.
- `lib/` — Pure, framework-agnostic browser helpers (`format/{status,datetime,location}.ts`, `location-tree.ts`, `sort-controller.ts`, `toast.ts`, typed custom event map `events.d.ts`). Must never import `features/`, `shared/`, `shell/`, or `routing/`.
- `shared/` — Cross-feature reusable modals and embed primitives (`<sm-add-model-modal>`, `<sm-add-unit-modal>`, `<sm-bulk-pool-modal>`, `<sm-catalog-modals>`, `<sm-embed-app-frame>`, `<sm-issue-resolve-modal>`, `<sm-share-link-modal>`). May import `@stagemanifest/ui/define/*` and `lib/`, never `features/` or `shell/`.
- `features/` — Isolated domain feature folders (`assets`, `auth`, `bulk`, `catalog`, `containers`, `dashboard`, `enrichment`, `events`, `issues`, `kits`, `labels`, `models`, `rf`, `settings`, `share`, `taxonomy`, `units`, `valuation`). Sibling features must never cross-import; inside `features/events/`, subfolders (`detail/`, `gear/`, `pack/`, `print/`) are isolated and root files (`sm-events-view.ts`, `sm-event-edit-modal.ts`) may not statically import `pack/` or `print/`. Tabs (`detail/sm-event-embedded-doc-host.ts`, `pack/`) and `print/` sheets are lazy-loaded strictly through `detail/event-lazy.ts`, with explicit boundary `exceptFrom` exemptions only for `detail/event-lazy.ts` (dynamic chunk table), `detail/sm-event-detail-view.ts` (static `gear/` imports for the Plan tab), and `pack/event-pack-planned.ts` (static `gear/` children import). Similarly, `features/models/sm-model-acoustics-card.ts` (`?view=speaker-card` iframe + `<sbus-speaker-acoustics-card>` fallback) is lazy-loaded through `features/models/model-charts-card.ts`.

## Core Engineering Guardrails

- **Node 26 Native TS Execution (`erasableSyntaxOnly` + `verbatimModuleSyntax`):** Never use `enum`, `const enum`, namespaces, or constructor parameter properties. Workspace packages export `./src/index.ts` plus any explicitly documented subpath exports in `package.json` (never `./src/*`); use `.js` extensions on relative intra-package imports and bare `@stagemanifest/*` specifiers across packages.
- **Exact Money, Weight & Canonical UTC Dates:** Store money as integer cents (`*_cents`), weight as integer grams (`weight_grams`), timestamps as canonical UTC ISO-8601 (`YYYY-MM-DDTHH:MM:SS.sssZ` via `normalizeInstant()`), and date-only values as `YYYY-MM-DD` (never `.toISOString().slice(0, 10)`).
- **Uniform Versioned JSON Columns:** Object columns (`specs_json`, `spec_overrides_json`) use `{ schemaVersion: 1, custom: {}, ... }`; list columns (`ports_json`, `requirements_json`, `provides_json`, `provides_internally_json`) use `{ schemaVersion: 1, items: [] }`.
- **Small, Focused Modules (`<= ~400` LOC target / `500` LOC ESLint cap):** Split domain logic cleanly into sub-domain modules and extract Shadow DOM CSS into `*.css.ts`. When a UI component approaches the 500-LOC cap, split by extracting a child custom element (owning its own state) or a Lit `ReactiveController`—never a render function with a `>10`-field props bag or a grab-bag `*-helpers.ts` / `*-sections.ts` file.
- **SPDX Headers & Doc Comments:** Every `.ts`/`.mjs` source file starts with:
  ```ts
  // Copyright (C) 2026 StageManifest Contributors
  // SPDX-License-Identifier: MIT
  ```
  with a top-of-file summary comment and concise JSDoc on exported symbols and classes.
- **Light + Dark Theme & Shadow DOM:** Use `light-dark()` tokens, `font-variant-numeric: tabular-nums` on numeric/cost/RF columns, `font: inherit; color: inherit` on native controls in Shadow DOM, and never `:host-context()`.
- **CUJ Verification & Visual/Ergonomics Review Discipline:** Whenever adding or modifying any user-facing feature, route, modal, or visual layout, update or add the corresponding co-located `CUJ_SUITE_DOC` and Playwright assertions in `docs/scripts/cuj-<domain>.ts` (always named by functional domain, never milestone numbers), run `npm run build:app && npm run docs:cujs`, and complete the fresh-context visual, ergonomics, and workflow review loop in [.agents/skills/cuj-visual-review/SKILL.md](.agents/skills/cuj-visual-review/SKILL.md) (pixels & flow first/code-blind pass, 1:1 zoomed slices for dense pages, non-leading briefs, realistic mixed-state fixtures, and surfacing remaining `MINOR` / ergonomic suggestions to the user rather than silently dismissing them) before concluding.
- **Deployment-Agnostic Repo:** Keep host-specific domains, ports, firewall rules, and CDN settings out of this repository; configure runtime behavior via standard environment variables.
