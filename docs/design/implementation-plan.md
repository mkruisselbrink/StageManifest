# StageManifest — Detailed Engineering Blueprint (v4, Final)

> Implementation blueprint for `StageManifest` (MIT), verified against `TwinEntry` / `WebSoundTools` / `WebSpeakerSim` engineering standards and hardened across 3 rounds of critical review (`C1–C8`, `F1–F6`, `S1–S6`, `R1–R6`, `A1–A5`, `O1–O8`, `SEC1–SEC8`, `OPS1–OPS4`, `E1–E6`, `D1–D4`, `N1–N11`, `P1–P11`). Site-specific infrastructure (domain, firewall, reverse-proxy/CDN rules, host deploy scripts, and cutover runbooks) is intentionally kept outside this open-source repository.

---

## 1. Product Focus, Scope & Decision Summary

**Primary v1 focus:** General AV asset cataloging (serialized units, bulk cable/consumable pools, containers/racks, kits, specs, manuals, activity history, labels) and Event planning (dates, availability conflicts, exact cable/accessory readiness, printable pack sheets, AV dashboards, `.wss-speaker.json` / embedded `WebStagePlot` & `WebSpeakerSim` workflows, and MCP AI backfill). Check-out/check-in flows stay lean and online-only in v1, while offline PWA mode delivers rock-solid **read-only** venue access to pinned pack lists and PDF manuals.

### Locked Architectural & Product Decisions

| Area                                               | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Hosting & Runtime Contract**                     | Deployment-agnostic single Node process configured purely via env vars (`HOST`, `PORT`, `DATA_DIR`, `PUBLIC_ORIGIN`, optional `CLIENT_IP_HEADER` + `TRUSTED_PROXY_CIDRS`, `INSTANCE_TIMEZONE`, `INSTANCE_CURRENCY`, `TURNAROUND_BUFFER_HOURS`). Cookies (`__Host-` + `Secure` when `PUBLIC_ORIGIN` is `https://`) and CSRF `Origin` checks derive solely from `PUBLIC_ORIGIN`; Node never issues HTTP→HTTPS redirects. Exposes `GET /healthz`, graceful `SIGTERM`/`SIGINT` shutdown, stdout JSON logs, and a generic `docs/self-hosting.md` + `deploy/stagemanifest.service.example`. Host-specific firewall, proxy/CDN rules, and cutover live in an external ops repo.                                                                                                                                                                                                                                                                                                                                                            |
| **Auth & Roles**                                   | Email/password (`scrypt` `N=131072`) + 30-day sliding session cookies + scoped Bearer API tokens (effective rights = `scopes ∩ owner.role`). **No web first-boot setup** — accounts, password resets, and large imports/backups run via server CLI (`stagemanifest ...`). Two roles (`users.role DEFAULT 'crew'`): **`admin`** and Operations **`crew`** enforced by `authorize(action, user)`; sensitive cost diffs stored in `activity_logs.sensitive_details_json` (admin-only). Passkeys deferred post-v1.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Runtime Dependencies**                           | Browser: **`lit` only**. Zero-DOM Layer 1 (`core`, `snipeit-import`, `state`, `pwa`): **0 deps**. `@stagemanifest/server`: **0 third-party runtime deps** (pure **Node 26 LTS** built-ins, `"engines": { "node": ">=26.0.0 <27.0.0" }`, via thin `DatabaseAdapter` over `node:sqlite`). `@stagemanifest/mcp`: single approved Node-only dep (`@modelcontextprotocol/sdk`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Tracking Modes**                                 | Unified `item_models` with 3 modes: `'serialized' \| 'bulk' \| 'consumable'` (reusable bulk expects return with explicit Write-Off; consumables auto-decrement `source_bulk_stock_id` by `packed - returned` on return).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Container Children & Packing**                   | Event states: **`planned → packing ↔ packed → on_site → returned`** (+ `on_site → packing`, `cancelled`). Container children are **computed dynamically while `planned`, frozen/materialized idempotently on `planned → packing` (and on mid-pack container edits)**, with `packed_at` writes in `packing`, `returned_at` writes in `packed \| on_site`, and first-class `event_container_overrides` (`exclude \| swap`). Trunk bulk is **additive** to loose bulk lines (with a non-blocking warning if loose demand exceeds loose-only stock); scanning an extra serialized unit prompts to auto-grow line quantity. Fitted bags (`Everse 8 Bag`) attach as `mount_kind = 'attached'` children of the speaker.                                                                                                                                                                                                                                                                                                                    |
| **Events, Loans & Repairs**                        | `events.event_kind IN ('gig', 'loan', 'repair')` reuses date-range overlap conflict detection for loans and vendor repairs (gig-only panels like cable readiness / WSS hide on loan/repair events). Includes `contact_name`, `contact_phone`, `client`, `address`, `crew_notes`, and **Duplicate Event**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Cable & RF Readiness**                           | Exact **bipartite max-flow** solver (~80 LOC pure TS) over a central requirement-kind registry. **Mics still require 1 XLR each** (snakes/CAT boxes do not erase mic-to-stagebox cables); **CAT Box pairs** use reciprocal `cat-box-send ↔ cat-box-return` with `1× shielded-cat6` on the send end only; **wireless TX/RX & IEM pairs** use role-specific `wirelessType` (`mic-tx \| mic-rx \| iem-tx \| iem-rx \| antenna \| distro \| capsule \| other`), optional `systemFamily`, and `normalizeBand()` so mic systems, IEMs, and passive accessories match accurately; per-event waivers cover house-provided gear.                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Offline PWA & Labels**                           | **Read-only offline venue cache in v1** (pinned event pack lists + overlapping conflicts + cost-free catalog snapshot + PDF manuals in Cache Storage; `401` prompts re-login without wiping cache; explicit logout wipes all caches). **No in-browser camera scanning or QR labels in v1** — fast manual tag entry + USB/BT HID keyboard-wedge scanner (reading existing 1D Code128 asset tags verbatim), plus printable zero-dep SVG **1D Code128** labels with configurable sheet/thermal printer templates.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **`WebSpeakerSim` / `.gll` & Embedded Workspaces** | Pure JSON / contract-based integration (no DSP port): attach `.gll`/`.clf`/`.frd` (`kind = 'gll_data'`) and `.wss-speaker.json` (`kind = 'wss_speaker'`, parsed via `stagebus/contracts/wss` across all 3 `BalloonSymmetry` modes `'axial' \| 'quadrant' \| 'none'`, layout `((fIdx * M + mIdx) * P + pIdx)`); model detail exposes `speakersimAppUrl` (`GET /api/models/:id`) and `<sm-model-acoustics-card>` renders a live `WebSpeakerSim` `?view=speaker-card` iframe when `SPEAKERSIM_APP_URL` is set, caching `AcousticProfileSummary` (`summaryVersion: 1`) via `PATCH /api/attachments/:id` for offline/unconfigured `<sbus-speaker-acoustics-card>` fallback. Event-level acoustic simulation uses the embedded **Acoustic Sim** tab (`<sm-event-embedded-doc-host>` + `event_embedded_documents` with `appKind = 'speakersim'`); legacy Event `.wss-project.json` import/export has been retired, while `wss_project` remains a supported attachment kind for Snipe-IT imports and historical `wss_import` activity rows. |
| **Audit, Currency & Backups**                      | `activity_logs` (with admin-only `sensitive_details_json`) + derived **"Where is it now?"** status. Single instance currency (`INSTANCE_CURRENCY`, default `USD`) + display units preference (`kg/lb`, `ft/m`). Generic `stagemanifest backup --out <dir> [--verify]` CLI performs hot `node:sqlite` `backup()` + `uploads/` `tar.gz` + optional temp-dir restore & `PRAGMA integrity_check` verification; scheduling & off-site sync are handled externally by the host/ops repo.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

### Traceability Matrix for Review Fixes _(All `[Designed]` — pending implementation & test verification)_

- **Correctness (`C1–C8`):** `[Designed]` Sweep-line `maxConcurrentDemand` (`C1`), exact max-flow cable allocator (`C2`), `ON DELETE RESTRICT` + bulk merge-repoint-delete (`C3`/`P1`), `ON DELETE RESTRICT` + `mount_kind` CHECK (`C4`), canonical UTC `normalizeInstant()` + window CHECKs + `INSTANCE_TIMEZONE` (`C5`), soft-retire vs. unreferenced hard-delete policy + attachment cleanup (`C6`), periodic mark-and-sweep blob GC (`C7`), preserve read-only offline cache on `401` (`C8`).
- **Round 2 & 3 Refinements (`F1–F6`, `N1–N11`, `P1–P11`):** `[Designed]` Deployment-agnostic env contract (`PUBLIC_ORIGIN`, `CLIENT_IP_HEADER`, `TRUSTED_PROXY_CIDRS`, no origin HTTPS redirect) (`N1`/`P6`), complete `packing` state machine (`packed → packing`, `on_site → packing`, mid-pack container materialization, idempotent re-materialization, explicit `returned_at` write window, live `exclude` handling) (`N2`/`P2`/`P11`), bulk merge repointing historical `source_bulk_stock_id` & `target_bulk_stock_id` (`P1`), contradiction-free `authorize(action, user)` matrix + `sensitive_details_json` + `scopes ∩ role` + crew unit-photo uploads (`N7`/`P3`), simple skip-existing Snipe-IT re-import (`P4`), role-aware wireless mic/IEM + `systemFamily` + `normalizeBand()` (`N5`/`P5`), shared `stagebus/contracts/wss` acoustic contracts (`N8`/`P7`), pinned Node 26 LTS (`P8`), raw-end overdue check (`P9`), `missingSpeakerRole` enrichment filter (`P10`), all 3 `DirectivityBalloon` symmetry modes & `((f*M+m)*P+p)` layout (`N9`), uniform `{ schemaVersion: 1, ... }` JSON object wrappers (`N10`), Snipe-IT `action_logs`/maintenance/accessory checks & server-side `worker_threads` (`N11`).
- **Snipe-IT, Security, Ops & Enrichment (`S1–S6`, `SEC1–SEC8`, `OPS1–OPS4`, `E1–E6`, `D1–D4`):** `[Designed]` Per-table row accounting + archived `.sql` + synthetic CI fixture (`S1–S6`), CLI user provisioning (`D2`), `PUBLIC_ORIGIN`-driven `__Host-` cookies + `CLIENT_IP_HEADER`/`TRUSTED_PROXY_CIDRS` + Phase 2 inline PDF browser check + `scrypt N=2^17` + dual IP/email login backoff (`D3`, `SEC1–SEC8`), built-in `stagemanifest backup --verify` + `/healthz` + graceful shutdown + stdout JSON logs (`OPS1–OPS4`), `base_updated_at` 3-way stale check + per-key `specs_json` approval + supersede-on-propose + derived pending badge + `summaryVersion` (`E1–E6`).

---

## 2. Monorepo Layout, Package DAG & Guardrails

### 2.1 Directory Layout

```text
StageManifest/
├── AGENTS.md                           # Operational rules & architectural invariants
├── LICENSE                             # MIT
├── package.json                        # Root npm workspaces + scripts
├── tsconfig.base.json                  # strict, es2022, bundler, erasableSyntaxOnly, verbatimModuleSyntax, types: []
├── eslint.config.js                    # SPDX, doc-comments, max-lines: 500, DAG enforcement
├── vitest.config.ts                    # Multi-project unit + integration test runner
├── .prettierrc.json                    # Google TS Style formatting
├── tools/
│   ├── register-ts-js.mjs              # Node registerHooks loader for direct .ts execution
│   ├── verify-snipeit.ts               # Lossless per-table Snipe-IT backup verification CLI
│   └── tsconfig.json                   # Scoped @types/node
├── packages/
│   ├── core/                           # @stagemanifest/core           (Layer 1: 0 deps, zero-DOM)
│   ├── snipeit-import/                 # @stagemanifest/snipeit-import (Layer 1: core only)
│   ├── state/                          # @stagemanifest/state          (Layer 1: core only, API + read-only IDB cache)
│   ├── pwa/                            # @stagemanifest/pwa            (Layer 1: 0 deps: ./client, ./sw, ./vite)
│   ├── server/                         # @stagemanifest/server         (Layer 2: Node-only, 0 runtime deps, HTTP + CLI)
│   ├── mcp/                            # @stagemanifest/mcp            (Layer 2: Node-only, @modelcontextprotocol/sdk)
│   └── ui/                             # @stagemanifest/ui             (Layer 3: lit + core)
├── app/                                # stagemanifest-web             (Layer 4: Lit PWA)
│   ├── index.html
│   ├── vite.config.ts                  # Dev proxy /api -> :3100 + @stagemanifest/pwa plugin
│   ├── docs/user-guide.md
│   ├── src/
│   └── tests/
│       ├── integration/
│       └── e2e/                        # Playwright E2E + SmPageDriver
├── docs/
│   ├── api/rest-api.md                 # REST API contract reference
│   ├── design/implementation-plan.md   # This document
│   ├── self-hosting.md                 # Generic env vars, reverse-proxy/CDN notes, backup CLI & systemd guide
│   ├── tutorials/
│   └── scripts/generate-screenshots.ts # Automated Retina screenshot pipeline
└── deploy/
    └── stagemanifest.service.example   # Minimal vendor-neutral systemd unit example
```

### 2.2 Strict Package Dependency DAG

```mermaid
flowchart TD
    CORE["@stagemanifest/core (0 deps, zero-DOM)"]
    SNIPE["@stagemanifest/snipeit-import (zero-DOM)"]
    STATE["@stagemanifest/state (API + read-only IDB cache, zero-DOM)"]
    PWA["@stagemanifest/pwa (0 deps: ./client, ./sw, ./vite)"]
    SERVER["@stagemanifest/server (Node-only, 0 deps, HTTP + CLI)"]
    MCP["@stagemanifest/mcp (Node-only MCP + sm-cli)"]
    UI["@stagemanifest/ui (lit + core)"]
    APP["app (StageManifest Lit PWA)"]

    SNIPE --> CORE
    STATE --> CORE
    SERVER --> CORE
    SERVER --> SNIPE
    MCP --> CORE
    UI --> CORE
    APP --> CORE
    APP --> STATE
    APP --> UI
    APP --> PWA
```

### 2.3 Mechanical Guardrails (`tsconfig.base.json` & `eslint.config.js`)

- **Node Native TS Safety (`F3`):** Enable `"erasableSyntaxOnly": true` and `"verbatimModuleSyntax": true` in `tsconfig.base.json` from Day 1 — banning `enum`, `const enum`, namespaces, and constructor parameter properties so every file that passes `tsc` runs cleanly under Node's built-in type stripping.
- **Direct TS Source Exports:** Workspace `package.json` `exports` point explicitly to `./src/index.ts` (never `./src/*`). Relative intra-package imports use `.js` extensions; cross-package imports use `@stagemanifest/*`.
- **Module Size Cap:** Target `<= 400` LOC; ESLint `max-lines: 500` (excluding blank lines and comments) on all non-test source modules. Extract Shadow DOM styles into companion `*.css.ts` files.
- **Custom ESLint Rules:**
  - `stagemanifest/spdx-header`: `// Copyright (C) 2026 StageManifest Contributors` + `// SPDX-License-Identifier: MIT`.
  - `stagemanifest/require-doc-comments`: file-top summary comment + JSDoc on exported classes/symbols.
  - `stagemanifest/no-host-context`: disallow `:host-context()` in Shadow DOM CSS.
  - `stagemanifest/no-utc-iso-date-slice`: disallow `.toISOString().slice(0, 10)` (use `todayIsoDate()` from `@stagemanifest/core`).
  - `no-restricted-imports`: enforces strict top-down DAG and blocks `node:*` / Layer 2 packages from browser layers and `lit` from Layer 1–2 packages.
- **Scoped `@types/node`:** Root `tsconfig.base.json` has `"types": []`; only `packages/server`, `packages/mcp`, `tools`, `docs`, and `app/tests/e2e` opt into `"types": ["node"]`.

---

## 3. SQLite Database Schema & Domain Invariants

All SQLite connections open through a thin `DatabaseAdapter` wrapper over `node:sqlite` (`DatabaseSync` + online `backup()`, easily swappable if needed) with a startup Node version check and:

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
```

- **Global ID format (`O3`):** Every `id TEXT PRIMARY KEY` is a **UUIDv7** (time-ordered, monotonic, generated in `@stagemanifest/core` via `createId()`).
- **Canonical timestamps (`C5`):** Every `*_at` column stores canonical UTC ISO-8601 (`YYYY-MM-DDTHH:MM:SS.sssZ`) validated by `normalizeInstant()` so SQLite lexicographic comparisons are exact. Date-only fields (`purchase_date`) store `YYYY-MM-DD`. Display and entry convert using `INSTANCE_TIMEZONE` (e.g. `America/Los_Angeles`).
- **Single currency:** Instance-wide `INSTANCE_CURRENCY` (default `'USD'`); all costs stored as integer cents (`*_cents INTEGER NULL CHECK (*_cents >= 0)`). No per-row `currency` columns.
- **JSON schema versioning (`N10`):** Every structured JSON column uses a uniform object wrapper with `"schemaVersion": 1` — `specs_json` & `spec_overrides_json` default to `'{"schemaVersion":1,"custom":{}}'`, and list columns (`ports_json`, `requirements_json`, `provides_json`, `provides_internally_json`) default to `'{"schemaVersion":1,"items":[]}'` — validated on every write.
- **Deletion Policy (`C6`):** Models and units referenced by any event item, assignment, container override, kit, or child link are **soft-retired** (`item_models.archived_at` / `asset_units.status = 'retired'`), never hard-deleted. Hard delete is allowed only when completely unreferenced across all tables (including `event_container_overrides`), and atomically removes polymorphic `attachments` rows (leaving disk cleanup to mark-and-sweep GC).

### 3.1 Reference, Import & Audit Tables

- **`schema_migrations`**: `version INTEGER PRIMARY KEY`, `applied_at TEXT NOT NULL`
- **`manufacturers`**: `id TEXT PK`, `slug TEXT UNIQUE NOT NULL`, `name TEXT NOT NULL`, `url TEXT`, `notes TEXT NOT NULL DEFAULT ''`, `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`
- **`suppliers`**: `id TEXT PK`, `name TEXT NOT NULL`, `url TEXT`, `contact_info TEXT NOT NULL DEFAULT ''`, `notes TEXT NOT NULL DEFAULT ''`, `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`
- **`locations`**: `id TEXT PK`, `name TEXT NOT NULL`, `parent_location_id TEXT NULL FK -> locations(id) ON DELETE RESTRICT`, `notes TEXT NOT NULL DEFAULT ''`, `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`
- **`categories`**: `id TEXT PK`, `slug TEXT UNIQUE NOT NULL`, `name TEXT NOT NULL`, `spec_schema_key TEXT NULL`, `default_tracking_mode TEXT NOT NULL DEFAULT 'serialized' CHECK (default_tracking_mode IN ('serialized', 'bulk', 'consumable'))`, `sort_order INTEGER NOT NULL DEFAULT 0`
- **`external_refs`**: `source TEXT NOT NULL`, `external_entity TEXT NOT NULL`, `external_id TEXT NOT NULL`, `internal_entity TEXT NOT NULL`, `internal_id TEXT NOT NULL`, `metadata_json TEXT NOT NULL DEFAULT '{}'` _(stores raw Snipe-IT source row + `sourceRowHash` SHA-256 for informational re-import diagnostics)_, `PRIMARY KEY (source, external_entity, external_id)`.
- **`import_runs`**: `id TEXT PK`, `source TEXT NOT NULL`, `filename TEXT NOT NULL`, `summary_json TEXT NOT NULL`, `raw_dump_attachment_id TEXT NULL FK -> attachments(id) ON DELETE SET NULL`, `created_at TEXT NOT NULL`
- **`activity_logs`**: `id TEXT PK`, `entity_type TEXT NOT NULL CHECK (entity_type IN ('model', 'unit', 'event', 'kit', 'bulk_stock', 'import'))`, `entity_id TEXT NOT NULL`, `action TEXT NOT NULL` (e.g. `'created'`, `'updated'`, `'moved'`, `'status_changed'`, `'packed'`, `'returned'`, `'issue_opened'`, `'issue_resolved'`, `'bulk_adjusted'`, `'bulk_merged'`, `'enrichment_approved'`), `actor_user_id TEXT NULL FK -> users(id) ON DELETE SET NULL`, `actor_token_id TEXT NULL FK -> api_tokens(id) ON DELETE SET NULL`, `summary TEXT NOT NULL`, `details_json TEXT NOT NULL DEFAULT '{}'`, `sensitive_details_json TEXT NULL` _(P3: cost diffs & imported Snipe-IT cost details written here at write time and omitted completely for `role = 'crew'`)_, `created_at TEXT NOT NULL`. Index: `(entity_type, entity_id, created_at DESC)`.

### 3.2 Unified Catalog (`item_models`)

- `id TEXT PK`, `slug TEXT UNIQUE NOT NULL`, `name TEXT NOT NULL`, `model_number TEXT NULL`
- `manufacturer_id TEXT NULL FK -> manufacturers(id) ON DELETE RESTRICT`
- `category_id TEXT NOT NULL FK -> categories(id) ON DELETE RESTRICT`
- `tracking_mode TEXT NOT NULL CHECK (tracking_mode IN ('serialized', 'bulk', 'consumable'))`
- `is_container INTEGER NOT NULL DEFAULT 0 CHECK (is_container IN (0, 1))`
- `is_public INTEGER NOT NULL DEFAULT 0 CHECK (is_public IN (0, 1))` _(retained for post-v1 public catalog)_
- `default_replacement_cost_cents INTEGER NULL CHECK (default_replacement_cost_cents >= 0)`
- `weight_grams INTEGER NULL CHECK (weight_grams >= 0)`
- `image_attachment_id TEXT NULL FK -> attachments(id) ON DELETE SET NULL`
- `wss_builtin_speaker_id TEXT NULL` _(only set when mapping to a built-in `WebSpeakerSim` speaker ID without an attached `.wss-speaker.json`)_
- `specs_json TEXT NOT NULL DEFAULT '{"schemaVersion":1,"custom":{}}'`
- `ports_json TEXT NOT NULL DEFAULT '{"schemaVersion":1,"items":[]}'`
- `requirements_json TEXT NOT NULL DEFAULT '{"schemaVersion":1,"items":[]}'`
- `provides_json TEXT NOT NULL DEFAULT '{"schemaVersion":1,"items":[]}'`
- `provides_internally_json TEXT NOT NULL DEFAULT '{"schemaVersion":1,"items":[]}'` _(items of `{ kind: string, capacity?: number }`)_
- `enrichment_status TEXT NOT NULL DEFAULT 'unreviewed' CHECK (enrichment_status IN ('unreviewed', 'verified'))` _(pending-proposal state is derived directly from `enrichment_proposals`, `E5`)_
- `archived_at TEXT NULL`
- `notes TEXT NOT NULL DEFAULT ''`, `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`
- Indexes: `(category_id)`, `(manufacturer_id)`, `(tracking_mode)`, `(enrichment_status)`, `(archived_at)`.

### 3.3 Serialized Units (`asset_units`), Bulk/Consumable Pools (`bulk_stock`) & Issues (`unit_issues`)

- **`asset_units`** (`tracking_mode = 'serialized'`):
  - `id TEXT PK`, `model_id TEXT NOT NULL FK -> item_models(id) ON DELETE RESTRICT`
  - `asset_tag TEXT UNIQUE NOT NULL` _(preserved verbatim including leading zeros, e.g. `'01035'`)_
  - `name TEXT NULL`, `serial TEXT NULL`, `order_number TEXT NULL`
  - `parent_unit_id TEXT NULL FK -> asset_units(id) ON DELETE RESTRICT` _(C4: prevents dangling `mount_kind`)_
  - `mount_kind TEXT NULL CHECK (mount_kind IN ('mounted', 'stored', 'attached'))`
  - `CHECK ((parent_unit_id IS NULL) = (mount_kind IS NULL))` _(C4 invariant enforced in SQLite)_
  - `home_location_id TEXT NULL FK -> locations(id) ON DELETE RESTRICT`
  - `purchase_cost_cents INTEGER NULL CHECK (purchase_cost_cents >= 0)`
  - `purchase_date TEXT NULL` (`YYYY-MM-DD`)
  - `supplier_id TEXT NULL FK -> suppliers(id) ON DELETE RESTRICT`
  - `warranty_months INTEGER NULL CHECK (warranty_months >= 0)`
  - `weight_grams_override INTEGER NULL CHECK (weight_grams_override >= 0)`
  - `spec_overrides_json TEXT NOT NULL DEFAULT '{"schemaVersion":1,"custom":{}}'`
  - `status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'needs_repair', 'missing', 'retired'))` _(A1 adds `'missing'`)_
  - `notes TEXT NOT NULL DEFAULT ''`, `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`
  - Indexes: `(model_id)`, `(parent_unit_id)`, `(home_location_id)`, `(status)`.

- **`bulk_stock`** (`tracking_mode IN ('bulk', 'consumable')`):
  - `id TEXT PK`, `model_id TEXT NOT NULL FK -> item_models(id) ON DELETE RESTRICT`
  - `location_id TEXT NULL FK -> locations(id) ON DELETE RESTRICT` _(C3/P1: deleting a location or container runs an explicit merge-repoint-delete transaction — adding `oldPool.quantity` to `targetPool`, repointing all `event_items.source_bulk_stock_id` & `event_container_overrides.target_bulk_stock_id` rows from `oldPool` to `targetPool`, logging the original pool in `activity_logs`, then deleting `oldPool` and the location/container)_
  - `container_unit_id TEXT NULL FK -> asset_units(id) ON DELETE RESTRICT`
  - `quantity INTEGER NOT NULL CHECK (quantity >= 0)`
  - `notes TEXT NOT NULL DEFAULT ''`, `updated_at TEXT NOT NULL`
  - `CHECK (NOT (location_id IS NOT NULL AND container_unit_id IS NOT NULL))`
  - Partial unique indexes:
    - `UNIQUE (model_id, location_id) WHERE location_id IS NOT NULL`
    - `UNIQUE (model_id, container_unit_id) WHERE container_unit_id IS NOT NULL`
    - `UNIQUE (model_id) WHERE location_id IS NULL AND container_unit_id IS NULL`

- **`unit_issues`**:
  - `id TEXT PK`, `unit_id TEXT NOT NULL FK -> asset_units(id) ON DELETE CASCADE`
  - `title TEXT NOT NULL`, `description TEXT NOT NULL DEFAULT ''`
  - `severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'blocking'))`
  - `status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved'))`
  - `reported_event_id TEXT NULL FK -> events(id) ON DELETE SET NULL`
  - `created_at TEXT NOT NULL`, `resolved_at TEXT NULL`, `resolution_notes TEXT NOT NULL DEFAULT ''`
  - Index: `(unit_id, status)`.

### 3.4 Kits / Pack Templates (`kits`, `kit_items`)

- **`kits`**: `id TEXT PK`, `slug TEXT UNIQUE NOT NULL`, `name TEXT NOT NULL`, `description TEXT NOT NULL DEFAULT ''`, `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`
- **`kit_items`**:
  - `id TEXT PK`, `kit_id TEXT NOT NULL FK -> kits(id) ON DELETE CASCADE`
  - `model_id TEXT NOT NULL FK -> item_models(id) ON DELETE RESTRICT` _(C6: prevents silently mutating kits)_
  - `pinned_unit_id TEXT NULL FK -> asset_units(id) ON DELETE RESTRICT`
  - `quantity INTEGER NOT NULL CHECK (quantity >= 1)`
  - `CHECK (pinned_unit_id IS NULL OR quantity = 1)`
  - `notes TEXT NOT NULL DEFAULT ''`

### 3.5 Attachments (`attachments`)

- `id TEXT PK`
- `entity_type TEXT NOT NULL CHECK (entity_type IN ('model', 'unit', 'event', 'import'))`
- `entity_id TEXT NOT NULL`
- `kind TEXT NOT NULL CHECK (kind IN ('photo', 'manual_pdf', 'datasheet_pdf', 'wss_speaker', 'wss_project', 'receipt', 'import_dump', 'other'))`
- `filename TEXT NOT NULL`, `mime_type TEXT NOT NULL`, `byte_size INTEGER NOT NULL CHECK (byte_size >= 0)`
- `sha256 TEXT NOT NULL`, `storage_path TEXT NOT NULL` (`blobs/<ab>/<sha256>`)
- `source_url TEXT NULL`
- `metadata_json TEXT NOT NULL DEFAULT '{}'` _(for `.wss-speaker.json` and `gll_data`, caches `{ acousticSummary: AcousticProfileSummary }` with `summaryVersion: 1` via `PATCH /api/attachments/:id`; `wss_project` remains supported for Snipe-IT imports and legacy attachments)_
- `created_at TEXT NOT NULL`
- Indexes: `(entity_type, entity_id, kind)`, `(sha256)`.
- **Blob GC (`C7`):** Deleting an attachment row only removes the SQLite row. A periodic server maintenance sweep (and `stagemanifest gc-blobs` CLI) deletes files under `uploads/blobs/` that have zero `attachments` references and an `mtime` older than 15 minutes, avoiding upload/delete races.

### 3.6 Events, Snapshot-on-Pack, Container Overrides & Waivers

- **`events`**:
  - `id TEXT PK`, `name TEXT NOT NULL`
  - `event_kind TEXT NOT NULL DEFAULT 'gig' CHECK (event_kind IN ('gig', 'loan', 'repair'))`
  - `venue TEXT NOT NULL DEFAULT ''`, `address TEXT NOT NULL DEFAULT ''`, `client TEXT NOT NULL DEFAULT ''`
  - `contact_name TEXT NOT NULL DEFAULT ''`, `contact_phone TEXT NOT NULL DEFAULT ''`
  - `start_at TEXT NOT NULL`, `end_at TEXT NOT NULL`
  - `load_out_at TEXT NULL`, `return_at TEXT NULL`
  - `CHECK (end_at >= start_at)`
  - `CHECK (load_out_at IS NULL OR load_out_at <= start_at)` _(C5)_
  - `CHECK (return_at IS NULL OR return_at >= end_at)` _(C5)_
  - `status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'packing', 'packed', 'on_site', 'returned', 'cancelled'))` _(N2 adds `'packing'`)_
  - `packing_snapshot_at TEXT NULL` _(set when transitioning `planned → packing` and freezing container children)_
  - `notes TEXT NOT NULL DEFAULT ''`, `crew_notes TEXT NOT NULL DEFAULT ''`
  - `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`
    _(Note: embedded `stageplot` and `speakersim` documents live in `event_embedded_documents`; legacy `wss_project` attachments, if imported or retained, live in `attachments(kind='wss_project')`.)_

- **`event_items`**:
  - `id TEXT PK`, `event_id TEXT NOT NULL FK -> events(id) ON DELETE CASCADE`
  - `model_id TEXT NOT NULL FK -> item_models(id) ON DELETE RESTRICT`
  - `quantity INTEGER NOT NULL CHECK (quantity >= 1)`
  - `packed_quantity INTEGER NOT NULL DEFAULT 0 CHECK (packed_quantity >= 0)` _(bulk/consumable)_
  - `returned_quantity INTEGER NOT NULL DEFAULT 0 CHECK (returned_quantity >= 0)` _(bulk/consumable)_
  - `pack_container_unit_id TEXT NULL FK -> asset_units(id) ON DELETE SET NULL` _(bulk/consumable lines; splitting across 2 trunks uses 2 lines)_
  - `source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'requirement', 'wss_import', 'kit', 'container_child'))` _(note: `'wss_import'` is retained for historical rows from retired `.wss-project.json` imports)_
  - `parent_event_item_id TEXT NULL FK -> event_items(id) ON DELETE CASCADE` _(populated on `planned → packing` materialization)_
  - `source_bulk_stock_id TEXT NULL FK -> bulk_stock(id) ON DELETE RESTRICT` _(N6: set on ALL bulk/consumable lines — defaulting to the model's single/home/unassigned pool, or picked when ambiguous — so consumable decrements & write-offs always target an exact pool)_
  - `notes TEXT NOT NULL DEFAULT ''`, `created_at TEXT NOT NULL`

- **`event_unit_assignments`**:
  - `id TEXT PK`, `event_id TEXT NOT NULL FK -> events(id) ON DELETE CASCADE`
  - `event_item_id TEXT NOT NULL FK -> event_items(id) ON DELETE CASCADE`
  - `unit_id TEXT NOT NULL FK -> asset_units(id) ON DELETE RESTRICT`
  - `binding_mode TEXT NOT NULL DEFAULT 'assigned' CHECK (binding_mode IN ('pinned', 'assigned', 'container_child'))`
  - `pack_container_unit_id TEXT NULL FK -> asset_units(id) ON DELETE SET NULL`
  - `override_blocking_issue INTEGER NOT NULL DEFAULT 0 CHECK (override_blocking_issue IN (0, 1))`
  - `packed_at TEXT NULL`, `returned_at TEXT NULL`
  - `UNIQUE (event_id, unit_id)`
  - Index: `(unit_id, event_id)`.

- **`event_container_overrides`** _(first-class sibling for planning-time exclusions & swaps, §2)_:
  - `id TEXT PK`, `event_id TEXT NOT NULL FK -> events(id) ON DELETE CASCADE`
  - `target_unit_id TEXT NULL FK -> asset_units(id) ON DELETE RESTRICT` _(consistent all-RESTRICT policy)_
  - `target_bulk_stock_id TEXT NULL FK -> bulk_stock(id) ON DELETE RESTRICT`
  - `CHECK ((target_unit_id IS NOT NULL) != (target_bulk_stock_id IS NOT NULL))`
  - `action TEXT NOT NULL CHECK (action IN ('exclude', 'swap'))`
  - `replacement_unit_id TEXT NULL FK -> asset_units(id) ON DELETE RESTRICT`
  - `CHECK (action != 'swap' OR (target_unit_id IS NOT NULL AND replacement_unit_id IS NOT NULL))`
  - `reason TEXT NOT NULL DEFAULT ''`, `created_at TEXT NOT NULL`
  - Partial unique indexes on `(event_id, target_unit_id)` and `(event_id, target_bulk_stock_id)`.

- **`event_requirement_overrides`**:
  - `id TEXT PK`, `event_id TEXT NOT NULL FK -> events(id) ON DELETE CASCADE`
  - `requirement_kind TEXT NOT NULL`, `waived_quantity INTEGER NOT NULL CHECK (waived_quantity >= 0)`, `reason TEXT NOT NULL DEFAULT ''`
  - `UNIQUE (event_id, requirement_kind)`

### 3.7 AI Enrichment Proposals (`enrichment_proposals`)

- `id TEXT PK`, `model_id TEXT NOT NULL FK -> item_models(id) ON DELETE CASCADE`
- `base_updated_at TEXT NOT NULL` _(E1: optimistic concurrency check against `item_models.updated_at`)_
- `proposed_specs_json TEXT NULL`, `proposed_ports_json TEXT NULL`, `proposed_requirements_json TEXT NULL`, `proposed_provides_json TEXT NULL`, `proposed_provides_internally_json TEXT NULL`, `proposed_weight_grams INTEGER NULL`, `proposed_notes TEXT NULL`
- `source_summary TEXT NOT NULL DEFAULT ''`
- `created_by_token_id TEXT NULL FK -> api_tokens(id) ON DELETE SET NULL`
- `status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'superseded'))`
- `created_at TEXT NOT NULL`, `reviewed_at TEXT NULL`
- **Multi-proposal rule (`E3`):** Creating a new proposal for `model_id` marks any prior `pending` proposal for that model as `'superseded'`, keeping one clean diff card per model in the Review Queue.

### 3.8 Auth & Scoped API Tokens

- **`users`**: `id TEXT PK`, `email TEXT UNIQUE NOT NULL`, `name TEXT NOT NULL`, `password_hash TEXT NOT NULL` (`scrypt$<N>$<r>$<p>$<saltHex>$<hashHex>` with `N=131072, r=8, p=1`), `role TEXT NOT NULL DEFAULT 'crew' CHECK (role IN ('admin', 'crew'))` _(fail-safe default, `N7`)_, `disabled_at TEXT NULL`, `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`
- **`sessions`**: `id TEXT PK`, `user_id TEXT NOT NULL FK -> users(id) ON DELETE CASCADE`, `token_hash TEXT UNIQUE NOT NULL`, `user_agent TEXT NOT NULL DEFAULT ''`, `expires_at TEXT NOT NULL`, `last_seen_at TEXT NOT NULL`, `created_at TEXT NOT NULL`
- **`api_tokens`**: `id TEXT PK`, `user_id TEXT NOT NULL FK -> users(id) ON DELETE CASCADE`, `name TEXT NOT NULL`, `token_prefix TEXT NOT NULL`, `token_hash TEXT UNIQUE NOT NULL`, `scopes_json TEXT NOT NULL`, `last_used_at TEXT NULL`, `expires_at TEXT NULL`, `revoked_at TEXT NULL`, `created_at TEXT NOT NULL`

---

## 4. Pure Core Algorithms (`@stagemanifest/core`)

Every calculation, validator, solver, and codec lives in `@stagemanifest/core` with co-located `*.test.ts` unit tests before any server endpoint or Lit component consumes it.

### 4.1 Module Map

```text
packages/core/src/
├── index.ts
├── id.ts                     # createId() (UUIDv7), allocateNextAssetTag()
├── money.ts                  # parseDecimalToCents, formatCents, sumCents
├── weight.ts                 # formatWeight (kg / lb preference), sumWeights
├── dates.ts                  # normalizeInstant, todayIsoDate, effectiveEventWindow
├── types/
│   ├── catalog.ts            # ItemModel, AssetUnit, BulkStock, Kit, Category, Location, ActivityLog
│   ├── specs.ts              # 9 category spec schemas (incl. Speaker role) + schemaVersion
│   ├── requirements.ts       # RequirementKind registry, ModelPort, ModelRequirement, ModelCapability
│   ├── events.ts             # Event, EventKind, EventStatus, EventItem, Assignment, ContainerOverride, Waiver
│   ├── enrichment.ts         # EnrichmentProposal, FieldDiff, KeyApprovalSelection
│   └── auth.ts               # UserRole, TokenScope, UserSummary, ApiTokenSummary
├── specs/
│   ├── schema-registry.ts    # Metadata for 9 AV categories + facet definitions + write validators
│   ├── effective-specs.ts    # getEffectiveUnitSpecs (shallow top-level override, arrays replaced, custom merged)
│   └── facet-filter.ts       # Multi-facet search + dynamic AV spec filters
├── containers/
│   ├── tree.ts               # buildContainerTree, validateParentAssignment (cycle/depth <= 8), rollups
│   ├── expand-event.ts       # Planned live expansion + materializeEventPackSnapshot()
│   └── unit-location.ts      # deriveUnitLocation() ("Where is it now?")
├── readiness/
│   ├── vocabulary.ts         # Canonical requirement kinds, groups, labels & validators (R1)
│   ├── max-flow.ts           # ~80 LOC exact Edmonds-Karp bipartite b-matching solver (C2)
│   └── solver.ts             # Readiness solver + newly-introduced-needs preview on suggestions
├── availability/
│   ├── sweep-line.ts         # maxConcurrentDemand(windows, demands) exact sweep-line (C1)
│   ├── conflicts.ts          # Unit/model availability, overdue events (injected `now`), blocking issues
│   └── state-machine.ts      # Allowed event transitions + validation rules (A1, A2)
├── rf/
│   └── rf-overview.ts        # Group wireless gear by effective unit band & RF range + event assignments
├── valuation/
│   └── valuation.ts          # Inventory category/container/event valuation + missing-cost audit
├── enrichment/
│   └── diff.ts               # 3-way stale check + per-key specs_json diff & selective merge (E1, E2)
└── labels/
    ├── parse-code.ts         # Raw Snipe-IT Code128 tags (preserving leading zeros), HID \r/\t trim, /u/<tag>, /hardware/<id>
    └── code128.ts            # Pure zero-dep 1D Code128 bar encoder -> SVG + configurable sheet/thermal templates
```

### 4.2 Container Expansion & Event Lifecycle State Machine (`N2`, `P2`, `P11`)

**Allowed Event Transitions (`availability/state-machine.ts`):**

- `planned → packing`: **Idempotent snapshot (`materializeEventPackSnapshot`, `P2.3`)** — materializes all currently computed container children (units & container `bulk_stock` rows) into concrete `event_items` (`source = 'container_child'`) and `event_unit_assignments` (`binding_mode = 'container_child'`), applying any `event_container_overrides` (`exclude` / `swap`), skipping/upserting any already-present `(event_id, unit_id)` or `source_bulk_stock_id` rows so re-entry never hits a `UNIQUE` conflict, and sets `packing_snapshot_at = now`. Subsequent rack reorganizations never mutate packing, packed, or historical events.
- **Mid-pack container edits & overrides (`P2.2`, `P11`):** While status is `packing` or `packed`, adding or removing a container line immediately runs `materializeEventPackSnapshot()` for that subtree. Adding an `exclude` override while in `packing` removes the materialized child row if unchecked (`packed_at IS NULL` / `packed_quantity = 0`), or returns a conflict asking to uncheck it first if already checked off.
- `packing → planned`: Optional unlock before finishing pack (removes unchecked auto-materialized `container_child` rows with `packed_at IS NULL` / `packed_quantity = 0`, preserves already-checked rows for idempotent re-entry, clears `packing_snapshot_at`).
- `packing → packed`: Gate verifying every serialized assignment has `packed_at` and every bulk line has `packed_quantity >= quantity` (or explicit operator acknowledgement).
- `packed → packing` (and `on_site → packing`, `P2.1`): Reopens packing when a forgotten item is discovered before or during a gig.
- `packed → on_site`: Marks gear departed.
- **Check-off write windows (`P2.4`):** `packed_at` / `packed_quantity` writes are allowed **only while in `packing`**. `returned_at` / `returned_quantity` writes are allowed **while in `packed | on_site`** (so crew check gear back in before closing the event via `→ returned`).
- `on_site → returned` (or `packed → returned`):
  - **Validation (`A1`):** If any serialized assignment lacks `returned_at` or any reusable bulk line has `returned_quantity < packed_quantity`, return a structured confirmation requirement listing unreturned items (allowing an `admin` to either return them, mark unreturned serialized units `status = 'missing'`, or explicitly write off lost reusable bulk stock from `source_bulk_stock_id`).
  - **Consumables (`R6`, `N6`):** Automatically decrements `bulk_stock.quantity` on `event_items.source_bulk_stock_id` by `max(0, packed_quantity - returned_quantity)` for `tracking_mode = 'consumable'` lines and logs an `activity_logs` entry.
- `planned | packing | packed → cancelled`: Releases all reservations cleanly (blocked if `on_site` — gear must return first).

**Additive Trunk Bulk & Auto-Grow Scanning (`§2`, `N6`):**

- Bulk pools stored inside a packed container (`Cable Trunk A` holding `4× 25ft XLR`) are **additive** to any explicit loose bulk lines (`8× 25ft XLR` → `12` total on the event), and BOTH count toward concurrent demand in availability checks. If loose demand exceeds loose-only (non-container) stock, availability emits a **non-blocking warning** (_"Requires opening a trunk"_).
- Scanning a serialized unit onto a line whose current assignments equal `quantity` prompts the operator to auto-grow `event_items.quantity` by `1` (or cancel).

### 4.3 Exact Max-Flow Cable & RF Readiness Solver (`readiness/`)

1. **Central Vocabulary Registry (`vocabulary.ts`, `R1`):** Defines canonical requirement kinds (e.g., `xlr-cable`, `iec-c13-power`, `nl4-speaker-cable`, `shielded-cat6`, `cat-box-send`, `cat-box-return`, `mic-stand`, `speaker-stand`, `aa-battery`, `9v-battery`, `adat-toslink`, `power-outlet`, plus dynamic wireless channel kinds `wireless-mic-rx:<family>:<band>` and `wireless-iem-tx:<family>:<band>`), human labels, and valid group memberships. Importer, UI, and MCP validate against this registry.
2. **Real-World Snake, CAT Box Pair & Wireless Mic/IEM Semantics (`R2`, `N5`, `P5`):**
   - Microphones and powered speakers require `xlr-cable` directly (to reach either the mixer or a stage box). Snakes (`Little Bro 6x2`) do **not** declare `provides: xlr-cable` so they never falsely erase mic-cable needs. _(Note: long stage-to-FOH runs and cable lengths are explicitly not flagged in v1.)_
   - **CAT Box Pairs (`N5`):** Reciprocal `provides`/`requires` — `CAT Box male/female` (`00202`) provides `1× cat-box-send` and requires `1× cat-box-return` + `1× shielded-cat6`; `CAT Box female/male` (`00203`) provides `1× cat-box-return` and requires `1× cat-box-send`. Packing the pair requires **exactly 1** shielded CAT6 cable; packing only one end immediately flags the missing mate (unit-tested against the real pair!).
   - **Role- & Family-Aware Wireless Pairing (`P5`):** Wireless specs use explicit role-oriented `wirelessType` values (`'mic-tx' | 'mic-rx' | 'iem-tx' | 'iem-rx' | 'antenna' | 'distro' | 'capsule' | 'other'`), optional `systemFamily` (e.g., `'sennheiser-ew-d'`, enrichable via MCP; falls back to `'any'` when unset), and `normalizeBand(raw)` (normalizing `'Q1-6 (470–526 MHz)'` / `'q1-6'` → `'Q1-6'`). Using `getEffectiveUnitSpecs(model, unit)`:
     - `'mic-rx'` provides `rfChannelCount ?? 1` of `wireless-mic-rx:<family>:<band>`; `'mic-tx'` requires `1×` matching channel.
     - `'iem-tx'` provides `rfChannelCount ?? 1` of `wireless-iem-tx:<family>:<band>`; `'iem-rx'` requires `1×` matching channel (respecting reversed IEM radio direction).
     - Non-paired gear (`'capsule'`, `'antenna'`, `'distro'`, `'other'`) emits zero TX/RX pairing requirements (preventing false shortfalls).
   - Multi-channel `provides_json` supports items that genuinely satisfy per-unit needs (e.g., a 6-outlet power strip providing `6× power-outlet`, or a multi-channel ADAT/loom bundle).
3. **Internal Rack Satisfaction with Capacity (`R4`):** `provides_internally_json` accepts `{ kind: string, capacity?: number }` (e.g., an 8-outlet rack power strip satisfies up to 8 mounted children's `iec-c13-power` requirements, rather than unlimited children).
4. **Exact Bipartite Max-Flow Allocation (`max-flow.ts`, `C2`):**
   - Build a small directed flow network `Source → [Packed Supply Nodes] → [Demand Kind Nodes] → Sink`:
     - Edge `Source → Supply_i` has capacity `capability.capacity * effectiveQty_i`.
     - Edge `Supply_i → Demand_k` has infinite capacity iff `capability.kind === k || capability.satisfiesKinds?.includes(k)`.
     - Edge `Demand_k → Sink` has capacity `netNeeded_k` (after subtracting internal rack satisfaction and per-event `waived_quantity`).
   - Run Edmonds-Karp (~80 LOC, deterministic node ordering) to find the **globally optimal** allocation — zero false shortfalls even with overlapping multi-purpose capabilities. Verify with property tests comparing against brute-force search on random small graphs.
5. **Candidate Suggestions with Newly-Introduced Needs (`R3`):** For any remaining shortfall, rank matching catalog models by available stock in the event window and surface any additional requirements that adding a candidate would introduce (e.g., _"Adding CAT Box male/female also requires 1× CAT Box Return and 1× Shielded CAT6"_).

### 4.4 Sweep-Line Availability & Conflict Detection (`availability/`)

All functions take an explicit `nowIso: string` parameter (`A3`) and optional `turnaroundBufferHours` (from `TURNAROUND_BUFFER_HOURS`, default `0`) for 100% pure, deterministic tests.

- **Effective window & overdue check (`P9`):** Let `rawEnd = e.returnAt ?? e.endAt`. Overdue is evaluated strictly against `rawEnd` (`status IN ('packing', 'packed', 'on_site') && rawEnd < nowIso`) so gear inside a turnaround buffer is never falsely flagged late. Overlap spacing uses `effectiveEnd = max(rawEnd + turnaroundBuffer, overdue ? nowIso : rawEnd)` for `status IN ('planned', 'packing', 'packed', 'on_site')`.
- **Sweep-line concurrency (`maxConcurrentDemand`, `C1`):** For each model across all active events overlapping target event `E` (including container-carried units/bulk, and excluding units marked `exclude` in `event_container_overrides`, `A4`), emit `(start, +demand)` and `(end, -demand)` boundary events (processing ends before starts at identical timestamps) and compute the exact peak concurrent demand over `window(E)`. Compare peak concurrent demand against operational supply (`available` units without unoverridden blocking issues, or total `bulk_stock`), plus a non-blocking warning if loose demand exceeds loose-only bulk stock (`N6`).
- **Derived "Where is it now?" (`deriveUnitLocation`):** Pure helper returning `{ state: 'on_site' | 'packed' | 'packing' | 'missing' | 'needs_repair' | 'retired' | 'in_container' | 'at_location' | 'unassigned', event?, containerChain[], homeLocation? }`.

### 4.5 `WebSpeakerSim` & Embedded Acoustics Integration (`stagebus/contracts/wss` & `stagebus/embed`)

Pure JSON / contract-based integration — zero DSP dependencies:

- **Acoustic & legacy attachments:** `.gll`, `.clf`, `.frd` files upload & download intact (`kind = 'gll_data'`) with no server-side binary parsing in StageManifest; `wss_project` remains a supported attachment kind for Snipe-IT imports and legacy attachments.
- **`.wss-speaker.json` parsing & `AcousticProfileSummary` caching (`stagebus/contracts/wss`, `N9`):**
  - Validates `format: 'wss-speaker-v1'` and balloon array length `attenuationDb.length === F * M * P` (contiguous layout `((fIdx * M + mIdx) * P + pIdx)`).
  - Handles all three `BalloonSymmetry` modes (`'axial'`, `'quadrant'`, `'none'`) accurately (never re-applying GLL meridian rotation, which WSS already applied on export).
  - Extracts `AcousticProfileSummary` (`summaryVersion: 1`, validated by `packages/server/src/http/schemas-acoustics.ts`), cached in `attachments.metadata_json.acousticSummary` on `wss_speaker` upload/reclassify or via `PATCH /api/attachments/:id`.
- **Model-Scoped `<sm-model-acoustics-card>` (`app/src/features/models/sm-model-acoustics-card.ts`):**
  - Lazy-loaded on Model Detail **Files & Acoustics** via `model-charts-card.ts` whenever `gll_data`, `wss_speaker`, `wssBuiltinSpeakerId`, or cached `acousticSummary` is present.
  - When online and `SPEAKERSIM_APP_URL` (`speakersimAppUrl` from `GET /api/models/:id`) is configured, mounts a live `WebSpeakerSim` `?embed=1&view=speaker-card` iframe over `stagebus/embed` (`scope: 'model'`), authorizing model `gll_data`/`wss_speaker` fetches and admin-only `apply-model-specs` (persisting model specs + caching `acousticSummary` via `PATCH /api/attachments/:id`).
  - When offline, unconfigured, or unreachable, gracefully falls back to `<sbus-speaker-acoustics-card>` using the cached `acousticSummary` (with slotted admin **"Apply Specs to Model"** when online).
- **Event-Scoped Embedded Workspaces (`<sm-event-embedded-doc-host>`):**
  - Replaces legacy `.wss-project.json` Event import/export (which has been retired, while historical `wss_import` activity/event-item rows remain intact) with first-class `event_embedded_documents` (`appKind: 'stageplot' | 'speakersim'`) on the Event Detail **Stage Plot & Patch** and **Acoustic Sim** tabs.
  - Shares `stagebus/embed` host plumbing (`<sm-embed-app-frame>`, `GET /api/events/:id/embed-context` returning `stageplotAppUrl` and `speakersimAppUrl`), readiness aggregation, and offline bundle inclusion (`embeddedDocuments`).

---

## 5. Snipe-IT Migration (`@stagemanifest/snipeit-import`)

### 5.1 Zero-Dep Parser & Safety

- **`zip-reader.ts`:** Pure Layer-1 ZIP Central Directory reader (supporting ZIP64 & data-descriptor bit-3 entries) via Web standard `DecompressionStream('deflate-raw')`. Fails clearly on password-protected / encrypted zips (`S6`). _(In `@stagemanifest/server`, heavy untrusted zip parsing is invoked inside a `worker_threads` worker with a timeout and decompressed-size cap — keeping Layer 1 free of `node:*` imports, `SEC5`, `N11`.)_
- **`mysql-dump-parser.ts`:** State-machine tokenizer parsing `CREATE TABLE` column lists and `INSERT INTO` multi-row tuples (handling MySQL escapes `\'`, `\"`, `\\`, `\n`, `\r`, `\t`, `\0`, `NULL`). Fuzz-tested alongside `zip-reader.ts` (`F5`).
- **CI Test Fixture (`S6`):** Commit a small synthetic Snipe-IT `.zip` fixture in `packages/snipeit-import/src/fixtures/` exercising all tables, escapes, NULLs, soft deletes, asset images, maintenances, action logs, custom fields, and cycles; keep the real backup check as a local CLI step.

### 5.2 Complete Mapping & Per-Table Accounting (`S1–S4`)

| Snipe-IT Source                                                               | StageManifest Target & Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `manufacturers`, `suppliers`, `locations`                                     | 1:1 import (filtering `deleted_at IS NULL`).                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `categories`                                                                  | Externalized, editable category-merge map (`Cables` acc `18` + asset `22` → `Cables`; `Bags/Covers` + `Cases/bags` → `Cases & Bags`), warning in preview if expected IDs are absent.                                                                                                                                                                                                                                                                                                             |
| `models` + `public/uploads/models/*`                                          | `item_models` + content-addressed `attachments(entity_type='model', kind='photo')` with magic-byte MIME detection. For Speaker models, infer `specs.role = 'sub'` when category/name matches `/\b(sub\|subwoofer)\b/i` (otherwise `null` for MCP enrichment).                                                                                                                                                                                                                                    |
| `assets` + `public/uploads/assets/*` + `storage/private_uploads/*`            | `asset_units` (preserving `asset_tag`, `name`, `serial`, `order_number`, exact `purchase_cost_cents`, `warranty_months`, `notes`) + unit photo/file attachments. Explicit reviewable status-label table (`deployable → available`, `archived → retired`, `undeployable → needs_repair`, `pending → available` with note unless overridden in preview, `S3`).                                                                                                                                     |
| `accessories` (3 XLR pools) + `accessories_users`                             | `item_models(tracking_mode='bulk', category='cables', provides={schemaVersion:1,items:[{kind:'xlr-cable',capacity:1}]})` + `bulk_stock`. Assert `accessories_users` is empty in `verify:snipeit` (or warn & account for any checked-out accessory rows, `N11`).                                                                                                                                                                                                                                  |
| `components` + `components_assets` (`Everse 8 Bag`)                           | Serialized unit attached as child of the `Everse 8` unit (`parent_unit_id = <everse8>`, `mount_kind = 'attached'`).                                                                                                                                                                                                                                                                                                                                                                              |
| `kits`, `kits_models`, `kits_accessories` (`EV ZLX-12BT Set`)                 | `kits` + `kit_items`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 22 `assigned_type = 'App\\Models\\Asset'` links                               | `asset_units.parent_unit_id` + `mount_kind` (`'mounted'` racks, `'stored'` mic kits, `'attached'` wireless capsules; transmitters keep `is_container = 0`).                                                                                                                                                                                                                                                                                                                                      |
| 9 Fieldsets / 31 Custom Fields + `models_custom_fields` + `assets._snipeit_*` | Explicit 31-field mapping table (unmapped keys preserved in `specs_json.custom`), including an explicit Snipe-IT `"Wireless type"` → `mic-tx \| mic-rx \| iem-tx \| iem-rx \| antenna \| distro \| capsule \| other` mapping table and `normalizeBand()` (`P5`). **Hoisting rule (`S2`):** if every unit of a model shares an identical non-empty `_snipeit_*` value and the model default is empty, hoist it to `item_models.specs_json`; otherwise store in `asset_units.spec_overrides_json`. |
| `asset_maintenances`                                                          | Imported into `unit_issues` (`status = 'resolved'` if `completion_date` set, else `'open'`; open rows default to `severity = 'info'` unless marked as repair/hardware failure → `'warning'`, `N11`).                                                                                                                                                                                                                                                                                             |
| `action_logs`                                                                 | Imported into `activity_logs` (preserving historical checkouts, check-ins, and audits; `actor_user_id = NULL` with Snipe-IT actor display name in `details_json.legacyActorName`; any Snipe-IT cost/price diff placed in `sensitive_details_json`; accessory/component/kit `item_type`s mapped to `'bulk_stock' \| 'unit' \| 'kit' \| 'model'`, `N11`, `P3`).                                                                                                                                    |
| `users`, `consumables`, `licenses`, depreciation/EOL                          | **Explicitly skipped & accounted for** in preview (users created via server CLI `D2`; assert `consumables`/`licenses` empty or warn if non-empty; raw source rows + `sourceRowHash` preserved in `external_refs.metadata_json` + original `.sql` archived in `import_runs`).                                                                                                                                                                                                                     |

- **Idempotent Re-Import Policy (`S4`, `P4`):** Solo-operator workflow — Snipe-IT is imported cleanly at cutover (freeze Snipe-IT, run final backup, import). Re-running `stagemanifest import snipeit` uses **skip-existing** via `external_refs` (never overwriting StageManifest edits; prints an informational count of rows whose `sourceRowHash` changed since initial import).
- **Verification CLI (`npm run verify:snipeit -- <backup.zip>`):** Runs into an in-memory SQLite DB, runs a second idempotent pass asserting 0 duplicates, and asserts **per-table row accounting** (`imported + intentionally_skipped + soft_deleted = total`) across every table in the dump.

---

## 6. Backend API, Server CLI, Security & Offline Cache

### 6.1 Server CLI Entrypoint (`@stagemanifest/server`, `D2`)

Run on the server host as the service user against the live WAL database (shares repositories & `scrypt` directly — no extra package):

- `stagemanifest user create --email <e> --name <n> [--role admin|crew]` _(prompts password on TTY, never CLI arg)_
- `stagemanifest user reset-password --email <e>` / `user list` / `user disable --email <e>`
- `stagemanifest sessions revoke --email <e>` / `tokens revoke <id>`
- `stagemanifest import snipeit <backup.zip> [--dry-run] [--status-map <json>]` _(avoids reverse-proxy upload size & timeout limits)_
- `stagemanifest migrate`
- `stagemanifest backup --out <dir> [--verify]` _(hot `node:sqlite` `backup()` + `uploads/` `tar.gz`; `--verify` restores into a temp dir and runs `PRAGMA integrity_check` + row-count check)_
- `stagemanifest gc-blobs`

### 6.2 Role Permission Matrix (`authorize(action, user)`, `N7`, `P3`)

Bearer token effective permissions are always **`token.scopes ∩ owner.role`** so a token can never exceed its owner's role.

| Action / Resource                                                                                                                                                                                                | `admin`                                   | `crew` (Operations)                                 |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | --------------------------------------------------- |
| Browse catalog, containers, kits, events, RF, readiness, manuals                                                                                                                                                 | Yes                                       | Yes _(all purchase/replacement costs omitted)_      |
| View activity log (`GET /api/activity`)                                                                                                                                                                          | Yes _(includes `sensitive_details_json`)_ | Yes _(`sensitive_details_json` omitted completely)_ |
| Open & resolve `unit_issues` + upload unit issue photos (`entity_type='unit', kind='photo'`)                                                                                                                     | Yes                                       | Yes                                                 |
| Event packing lifecycle (`planned → packing`, `packing → packed`, `packed → packing`, `packed → on_site`, `on_site → packing`)                                                                                   | Yes                                       | Yes                                                 |
| Pack & return check-offs (`packed_at`/`packed_quantity` in `packing`, `returned_at`/`returned_quantity` in `packed \| on_site`, bind/scan unit, packing-time `source_bulk_stock_id` pick & extra-scan auto-grow) | Yes                                       | Yes                                                 |
| Close event (`packed \| on_site → returned`) when **all** items returned                                                                                                                                         | Yes                                       | Yes                                                 |
| Close event (`→ returned`) with **missing/unreturned items** or bulk write-offs                                                                                                                                  | Yes                                       | No                                                  |
| Create / edit / delete / duplicate events, cancel events (`→ cancelled`), apply readiness waivers, edit embedded Stage Plot / Acoustic Sim docs                                                                  | Yes                                       | No                                                  |
| Create / edit / retire / delete models, units, bulk stock, kits, locations, categories, suppliers, non-issue attachments                                                                                         | Yes                                       | No                                                  |
| Insurance & Valuation dashboard, Enrichment Review Queue, API tokens, Admin / Backup                                                                                                                             | Yes                                       | No                                                  |

### 6.3 HTTP REST API Surface (`docs/api/rest-api.md`, route-sync tested)

A Vitest docs-integrity test asserts that every registered route in `@stagemanifest/server` is documented in `docs/api/rest-api.md`.

- **Health:** `GET /healthz` (unauthenticated minimal `{ ok: true, db: 'ok' }` for systemd/proxy probes).
- **Auth:** `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/password`. _(No web first-boot setup; if zero users exist, login page displays CLI instructions.)_
- **API Tokens (`admin` only):** `GET/POST /api/tokens` (returns plaintext once, supports expiry), `DELETE /api/tokens/:id`.
- **Catalog & Meta:** `CRUD /api/{categories,manufacturers,suppliers,locations}` (location/container delete supports `?mergeBulkIntoLocationId=...` or `?mergeBulkIntoContainerId=...` — atomically merging quantity and repointing historical `source_bulk_stock_id` / `target_bulk_stock_id` FKs, `C3`/`P1`), `CRUD /api/models` (archive/retire vs. unreferenced hard delete), `CRUD /api/units` (`POST /api/units` allocates the next `asset_tag` atomically inside the SQLite transaction when omitted; `GET /api/units/next-tag` is preview-only), `GET/PUT /api/bulk-stock`, `POST /api/bulk-stock/transfer`, `CRUD /api/kits`, `GET /api/activity`. _(Role-aware serializers omit cost columns & `activity_logs.sensitive_details_json` for `role = 'crew'`.)_
- **Issues:** `GET/POST /api/issues`, `PATCH/DELETE /api/issues/:id`.
- **Attachments (Raw-Binary Uploads Only, `F5`):**
  - `POST /api/{models,units,events}/:id/attachments` with `Content-Type`, `X-Filename`, `X-Attachment-Kind`, optional `X-Source-Url` (no multipart parser; configurable `MAX_UPLOAD_MB`, default `50 MB`; `crew` permitted for `units/:id/attachments` with `kind='photo'`).
  - `GET /api/attachments/:id/file`, `DELETE /api/attachments/:id`.
- **Events, Packing & Embedded Docs:** `CRUD /api/events`, `POST /api/events/:id/duplicate`, `POST /api/events/:id/transition` (enforces state machine + idempotent `planned → packing` snapshot + `on_site → returned` unreturned check), `POST/PATCH/DELETE /api/events/:id/items`, `POST /api/events/:id/apply-kit`, `POST/PATCH/DELETE /api/events/:id/assignments`, `PUT/DELETE /api/events/:id/container-overrides`, `GET /api/events/:id/readiness`, `PUT/DELETE /api/events/:id/waivers/:kind`, `GET /api/events/:id/conflicts`, `CRUD /api/events/:id/documents` + `PATCH /api/events/:id/documents/:docId/summary` + `GET /api/events/:id/embed-context` + `GET /api/events/:id/stage-plot`. _(Legacy `.wss-project.json` event import/export routes are retired.)_
- **Offline Bundle (Read-Only):** `GET /api/offline/event-bundle/:eventId` (returns pinned event + expanded pack list + overlapping event bindings + cost-free catalog subset).
- **Enrichment:** `GET /api/models?missingManual=true&missingSpeakerRole=true&enrichmentStatus=unreviewed` (`P10`), `GET /api/enrichment/proposals?status=pending`, `POST /api/models/:id/proposals`, `POST /api/enrichment/proposals/:id/{approve,reject}` (`approve` accepts per-key selection + checks `base_updated_at`).
- **Legacy Bookmark Convenience (`S5`/`D4`):** Optional `GET /hardware/:snipeitId` → `302 /u/:assetTag` via `external_refs`.

### 6.4 Runtime Configuration & Security Controls (`N1`, `D3`, `P6`, `SEC2–SEC8`)

- **Deployment-Agnostic Runtime Env Contract:**
  - `HOST` (default `127.0.0.1`), `PORT` (default `3100`), `DATA_DIR` (holds `stagemanifest.db` and `uploads/`), `PUBLIC_ORIGIN` (e.g. `https://assets.example.com` or `http://localhost:5173`), `STAGEPLOT_APP_URL` & `SPEAKERSIM_APP_URL` (optional HTTP/HTTPS origins for embedded `WebStagePlot` & `WebSpeakerSim` iframes), `INSTANCE_TIMEZONE` (default `UTC`), `INSTANCE_CURRENCY` (default `USD`), `TURNAROUND_BUFFER_HOURS` (default `0`), `MAX_UPLOAD_MB` (default `50`).
  - **No origin HTTP→HTTPS redirects:** Node serves HTTP cleanly and lets any reverse proxy, tunnel, or CDN handle TLS termination and redirects (preventing redirect loops under flexible/TLS-terminating proxies).
  - **Graceful shutdown:** Handle `SIGTERM`/`SIGINT` by stopping new connections, draining in-flight requests, and closing SQLite cleanly.
- **Cookies, Sliding TTL & CSRF:** Derive HTTPS mode strictly from `PUBLIC_ORIGIN.startsWith('https://')` — when HTTPS, set cookie name `__Host-sm_session` with `HttpOnly; Secure; Path=/; SameSite=Lax` (falling back to `sm_session` without `Secure` only for local `http://` dev). 30-day sliding TTL refreshed on authenticated activity. Validate `Origin` header against `PUBLIC_ORIGIN` (plus custom `X-StageManifest-Request: 1`) on all cookie-authenticated mutations.
- **Trusted Proxy Client IP & Rate Limiting:** Optional `CLIENT_IP_HEADER` (e.g. `CF-Connecting-IP` or `X-Forwarded-For`) and `TRUSTED_PROXY_CIDRS` (comma-separated v4/v6 CIDRs or path to a newline-delimited CIDR file, plus loopback when configured). Only trust `CLIENT_IP_HEADER` when `req.socket.remoteAddress` matches `TRUSTED_PROXY_CIDRS` (otherwise fall back to `req.socket.remoteAddress` and log a warning). Apply progressive login backoff per `(clientIP, email)` **plus** a gentle capped global per-email backoff.
- **Passwords:** `node:crypto` `scrypt` with `N=131072 (2^17), r=8, p=1` (`maxmem: 256 * 1024 * 1024`), 16-byte random salt, `timingSafeEqual`.
- **Caching Headers:** `Cache-Control: private, no-store` on every `/api/*` and `/api/attachments/*` response; `Cache-Control: no-cache` on `index.html` and `sw.js`; `Cache-Control: public, max-age=31536000, immutable` on Vite hashed assets.
- **App Shell & Upload Headers:**
  - App shell: strict CSP (`default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'`, dynamically appending `; frame-src 'self' <origins>` from configured `STAGEPLOT_APP_URL` and `SPEAKERSIM_APP_URL`), `Referrer-Policy: same-origin`, `X-Content-Type-Options: nosniff`.
  - Attachments: magic-byte MIME validation, `X-Content-Type-Options: nosniff`. Allow `Content-Disposition: inline` strictly for `image/jpeg`, `image/png`, `image/webp`, and `application/pdf`; force `attachment` for SVG/JSON/GLL/other. **Phase 2 browser verification (`SEC4`):** test inline PDFs in Chrome, Safari, and Firefox — omit `sandbox` on `application/pdf` if Chrome's PDF viewer rejects it, keeping `default-src 'none'; frame-ancestors 'self'`.
- **Observability (`OPS4`):** Structured JSON logs to stdout with per-request `requestId`, latency, status, and safe non-leaking error responses.
- **Self-Hosting Docs (`docs/self-hosting.md`):** Document generic reverse-proxy/CDN guidance (caching exclusions on `/api/*`, disabling HTML rewriting/script injection, allowing Bearer `Authorization` traffic past bot filters, firewalling origin ports, and scheduling `stagemanifest backup --out ... --verify`) without hardcoding any specific host or deployment.

### 6.5 Read-Only Offline Venue PWA (`@stagemanifest/state` + `@stagemanifest/pwa`)

- **Service Worker (`@stagemanifest/pwa`):** Precaches app shell static assets (`app/dist/`), network-first for navigation (SPA fallback excluding `/api/*` and `/hardware/*`), never blindly caches `/api/*`. Calls `navigator.storage.persist()` when pinning offline data (`O6`).
- **IndexedDB Read Mirror (`@stagemanifest/state`, `'memory'` fallback for Node tests):**
  - `catalog_snapshot`: models, categories, manufacturers, units, bulk pools — **omitting all purchase/replacement cost fields** (`O5`).
  - `event_bundles`: full pack list + overlapping event bindings (`O8`) for pinned/active events.
  - `'sm-manuals-v1'` Cache Storage bucket keyed by `/api/attachments/<id>/file?sha=<sha256>` for explicitly pinned PDF manuals.
- **Session Expiry vs. Logout (`C8`):** On `401 Unauthorized`, show an inline re-login modal **without deleting** pinned manuals or cached event bundles. Only an explicit **Log Out** wipes all IDB stores and `'sm-manuals-v1'`.

---

## 7. External AI Agent MCP Server & CLI (`@stagemanifest/mcp`)

Talks strictly to `@stagemanifest/server` over HTTP using `STAGEMANIFEST_URL` + scoped Bearer token (`STAGEMANIFEST_TOKEN`).

- **MCP Tools (`@modelcontextprotocol/sdk`, stdio):** `list_models_needing_enrichment`, `get_model_details`, `list_category_spec_schemas` (also returns the canonical requirement-kind vocabulary), `propose_model_enrichment` (passes `baseUpdatedAt` for 3-way stale safety, writes `enrichment_proposals` only), `upload_model_attachment` (raw-binary POST), `search_catalog`.
- **Companion CLI (`sm-cli`):** `models list`, `models propose`, `models upload`.

---

## 8. Frontend Architecture (`@stagemanifest/ui` & `app/`)

### 8.1 Shared Domain Primitives (`@stagemanifest/ui`, Rule of Two from Day 1)

- `sm-tokens.css.ts` / `sm-surfaces.css.ts` (`light-dark()`, `tabular-nums`, `font: inherit; color: inherit`, `@media print` pack-sheet & label-sheet layouts).
- `<sm-modal>`, `SmDialogBase`, `SmComboboxBase`.
- `<sm-model-picker>`, `<sm-unit-picker>`, `<sm-location-picker>`, `<sm-container-picker>`, `<sm-spec-filter-bar>`.
- `<sm-money-input>` (hidden for `crew`), `<sm-weight-input>` (respects kg/lb preference).
- `<sm-attachment-drawer>` (photo gallery, inline PDF preview + iOS-safe "Open PDF" tab button, raw-binary upload dropzone).
- `<sm-model-acoustics-card>` (`app/src/features/models/sm-model-acoustics-card.ts` — live `WebSpeakerSim` `?view=speaker-card` iframe when `SPEAKERSIM_APP_URL` is configured, falling back to `<sbus-speaker-acoustics-card>` over cached `AcousticProfileSummary` + "Apply Specs to Model").
- `<sm-tag-scanner-input>` (USB/Bluetooth HID keyboard-wedge listener ignoring focused text inputs + instant manual asset-tag entry; no camera code in v1).
- `<sm-toast>`, `<sm-offline-banner>`.

### 8.2 App Views & Single Print Renderer

1. **Catalog & Faceted Spec Browser + Quick-View Drawer** (with unit "Where is it now?" badge, activity timeline, unit photos, PDF manuals, and `<sm-model-acoustics-card>`).
2. **Containers & Racks Tree View** (recursive weight/value rollups, unit move, bulk transfer, safe container delete with bulk merge).
3. **Kits / Pack Templates View** (`EV ZLX-12BT Set` + reusable gig templates).
4. **Events (`gig | loan | repair`) & Pack Mode:**
   - Events list/calendar with overlap warnings + **Duplicate Event**.
   - **Plan tab:** Contact/venue/client/crew notes; add models, pinned units, or kits; container child exclusions/swaps (`event_container_overrides`); live **Cable & Accessory Readiness** panel (exact max-flow, newly-introduced-needs hint on suggestions, house waivers, and embedded Stage Plot / Acoustic Sim demands); live sweep-line conflict & blocking-issue alerts.
   - **Stage Plot & Patch** & **Acoustic Sim** tabs: Multi-document `<sm-event-embedded-doc-host>` workspaces (`WebStagePlot` via `STAGEPLOT_APP_URL`, `WebSpeakerSim` via `SPEAKERSIM_APP_URL`) with offline SVG/summary fallbacks.
   - **Pack / Return tab:** `planned → packing` snapshot transition, case/rack grouping, HID/manual tag check-off (auto-grow prompt on extra unit), pool picker when bulk `source_bulk_stock_id` is ambiguous, `packing → packed` completion gate, unreturned-item confirmation & `'missing'` / consumable decrement flow, one-tap "Log Issue", "Pin Offline" button (caches event + linked manuals).
   - **Single Printable Pack Sheet (`@media print`):** One client renderer (works offline too — no duplicate server HTML endpoint), grouped by case/rack with venue/contact header, checkboxes, cable summary, and optional value subtotal (admin only).
5. **Printable 1D Label Sheet View:** Select units (or newly created units with atomically allocated tags) → renders zero-dep inline SVG **1D Code128 (`<tag>`)** printable labels with configurable label-template settings (`@page` dimensions, columns, label width/height, margins — supporting both Avery-style sheets and Brother/Dymo/Zebra thermal printers).
6. **RF / Wireless Overview** (grouped by effective unit band & RF range + event assignments).
7. **Insurance & Valuation Dashboard** (`admin` only: category & per-event replacement/purchase rollups, missing-cost audit, CSV/print export).
8. **Maintenance / Issues Log** (open/resolved issues, quick resolve, affected upcoming events).
9. **Enrichment Review Queue** (`admin` only: 3-way stale indicator, per-key `specs_json` diff checkboxes, newly uploaded PDF preview, Approve / Reject).
10. **Settings & Admin** (`admin` only: API tokens with expiry & revoke, Locations/Categories/Units preference, Activity Log viewer, Password change).

---

## 9. Phased Execution Plan (Local E2E First, Deploy at Phase 6)

Every phase closes with `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`, and clean atomic commits.

### Phase 1 — Monorepo Scaffold, Core Domain & Snipe-IT Importer

- **1.1 Workspace & Tooling:** `package.json` (`"engines": { "node": ">=26.0.0 <27.0.0" }`, `P8`), `tsconfig.base.json` (`erasableSyntaxOnly`, `verbatimModuleSyntax`, `types: []`), `eslint.config.js` (SPDX, doc-comments, `max-lines: 500`, DAG), `.prettierrc.json`, `vitest.config.ts`, `tools/register-ts-js.mjs`, `LICENSE`, `AGENTS.md`.
- **1.2 `@stagemanifest/core`:** UUIDv7 + next-tag allocator, money/weight/canonical-UTC dates, 9 AV spec schemas + registry + uniform `{ schemaVersion: 1, ... }` JSON validators + shallow-override `getEffectiveUnitSpecs`, container tree + cycle guard + `deriveUnitLocation` + idempotent `materializeEventPackSnapshot`, exact Edmonds-Karp max-flow cable & wireless mic/IEM readiness solver (with property tests vs. brute force, CAT box pair test, wireless mic/IEM/band-mismatch tests, `normalizeBand`) + requirement-kind registry, sweep-line `maxConcurrentDemand` (raw-end overdue check) + complete event state machine (`planned → packing ↔ packed → on_site → returned`, `on_site → packing`, mid-pack materialization & `exclude` handling), RF overview, valuation, 3-way enrichment diff, shared `stagebus/contracts/wss` `.wss-speaker.json` (all 3 `BalloonSymmetry` modes) codecs, and zero-dep Code128 SVG encoder + `parseScannedCode`.
- **1.3 `@stagemanifest/snipeit-import` + Synthetic Fixture & Verification CLI:** Zero-dep ZIP64 reader + MySQL dump tokenizer (+ fuzz tests), full mapper (including `asset_maintenances`, `action_logs` w/ `legacyActorName` & `sensitive_details_json`, asset/private images, hoisting rule, Speaker `role` sub heuristic, Wireless type mapping table, `Everse 8 Bag` attached child, `EV ZLX-12BT Set` kit, per-table accounting), committed synthetic Snipe-IT zip fixture for CI, and `npm run verify:snipeit -- <path-to-backup.zip>` verified locally against a real Snipe-IT export.

### Phase 2 — Zero-Dep Backend Server, SQLite, Auth, CLI & Attachments

- **2.1 SQLite & Repositories (`packages/server/src/db/`):** Thin `DatabaseAdapter` over `node:sqlite`, startup Node 26 version check, `0001_initial.sql` (all constraints/indexes/partial uniques, `users.role DEFAULT 'crew'`, `activity_logs.sensitive_details_json`, uniform JSON wrappers), migration runner, repositories, atomic tag allocation in `POST /api/units`, and bulk merge-repoint-delete flow (with historical-event integration test, `P1`).
- **2.2 Auth, Roles, Security & Server CLI:** `scrypt` (`N=131072`), 30-day sliding cookies (`__Host-sm_session` when `PUBLIC_ORIGIN` is `https://`), `PUBLIC_ORIGIN` CSRF check, generic `CLIENT_IP_HEADER` + `TRUSTED_PROXY_CIDRS` CIDR matcher + dual IP/email login backoff, central `authorize(action, user)` matrix (`scopes ∩ role`) + `sensitive_details_json` separation, scoped expiring Bearer tokens, raw-binary attachment storage + mark-and-sweep blob GC + `worker_threads` zip parser (in `@stagemanifest/server`), `/healthz`, graceful `SIGTERM`/`SIGINT` shutdown, structured stdout JSON logs, and `stagemanifest` admin CLI (`user`, `sessions`, `tokens`, `import snipeit`, `migrate`, `backup --out <dir> [--verify]`, `gc-blobs`).
- **2.3 Full REST API + Smoke Tests:** All endpoints + `docs/api/rest-api.md` + route-coverage docs-integrity test. Integration test suite covering auth/permission matrix/CSRF/cost-omission, `TRUSTED_PROXY_CIDRS` enforcement, bulk merge-repoint-delete with event history, container cycles, full `packing` state machine (including reopen & idempotent re-materialization), sweep-line conflicts, max-flow readiness, enrichment 3-way stale check + `missingSpeakerRole` filter, `backup --verify` round-trip, standalone direct-TS boot smoke test (`F3`), and early browser verification of inline PDF CSP headers in Chrome/Safari/Firefox (`SEC4`).

### Phase 3 — State Layer, Shared Lit Primitives, Catalog, Containers, Kits & Labels

- **3.1 `@stagemanifest/state` & `@stagemanifest/pwa`:** Typed HTTP client, reactive stores, read-only IDB offline mirror (cost-free catalog snapshot + event bundles + `'memory'` fallback), SW precache + `'sm-manuals-v1'` Cache Storage + `navigator.storage.persist()`.
- **3.2 `@stagemanifest/ui`:** Shared primitives (`<sm-modal>`, `SmDialogBase`, `SmComboboxBase`, model/unit/location/container pickers, `<sm-spec-filter-bar>`, `<sm-money-input>`, `<sm-weight-input>`, `<sm-attachment-drawer>`, `<sm-tag-scanner-input>`, `<sm-toast>`, `<sm-offline-banner>`).
- **3.3 `app/` Shell & Core Inventory Views:** Login view (with CLI hint when 0 users), responsive layout, Catalog & Faceted Spec Browser + Quick-View Drawer ("Where is it now?", unit photos, activity log), Model/Unit/Bulk/Consumable editors, Containers & Racks Tree View, Kits View, and Printable 1D Code128 Label Sheet view (with Avery sheet & thermal printer templates).

### Phase 4 — Events, Exact Cable Readiness, Pack Mode & Read-Only Offline PWA

- **4.1 Event Planning:** Event list/calendar (`gig | loan | repair`), contact/client/address/crew notes, Duplicate Event, Plan tab (models, pinned units, kits, container exclusions/swaps, bulk pool selection), live **Cable & RF Readiness** panel (max-flow solver, CAT box pair + wireless band matching, suggestions with newly-introduced needs, house waivers), and live sweep-line conflict, loose-stock & blocking-issue warnings.
- **4.2 Pack/Return, HID Scanner, Print Pack Sheet & Read-Only Offline Mode:** `planned → packing → packed` workflow, case/rack checklist, HID/manual tag scanner (with auto-grow prompt & authenticated `/u/<tag>` routing), unreturned/missing/consumable return confirmation, single `@media print` pack sheet, "Pin Offline" event + PDF manual caching, and `401` preserve-on-relogin vs. logout wipe verification.

### Phase 5 — AV Dashboards, `WebSpeakerSim` v1 & AI Agent MCP/CLI

- **5.1 Operational Dashboards:** RF / Wireless Overview, Insurance & Valuation Dashboard (`admin` only, missing-cost audit + CSV/print), Maintenance / Issues View, and Settings/Admin (API token manager, Activity Log, units preference, label template defaults).
- **5.2 `WebSpeakerSim` & Embedded Acoustics Integration:** `.wss-speaker.json` upload summary (all 3 `BalloonSymmetry` modes) + `PATCH /api/attachments/:id` `acousticSummary` caching + `<sm-model-acoustics-card>` (`?view=speaker-card` live iframe via `SPEAKERSIM_APP_URL` + `<sbus-speaker-acoustics-card>` fallback + "Apply Specs") and embedded Event **Acoustic Sim** tab (`<sm-event-embedded-doc-host>`).
- **5.3 `@stagemanifest/mcp` & Enrichment Review Queue:** MCP server (`@modelcontextprotocol/sdk`) + `sm-cli` + Enrichment Review Queue UI (3-way stale check, `missingSpeakerRole` filter, per-key `specs_json` diff & selective approval).

### Phase 6 — Full E2E Verification, Docs, Screenshots & Self-Hosting Guide

- **6.1 Playwright E2E Suite (`SmPageDriver`):** Complete local E2E verification across all v1 workflows (`admin` & `crew` roles, Snipe-IT CLI import, catalog facets, containers/kits, event planning + readiness + `packing` snapshot & reopen, read-only offline mode & `401` re-login, printable pack & Code128 label sheets, embedded `WebStagePlot` / `WebSpeakerSim` docs, MCP proposal approval, RF/valuation/issues).
- **6.2 Documentation & Automated Retina Screenshots:** `app/docs/user-guide.md`, `docs/tutorials/`, `docs/scripts/generate-screenshots.ts` (`npm run docs:screenshots`), `docs-integrity.test.ts`, and visual inspection of every PNG.
- **6.3 Generic Self-Hosting Docs (`docs/self-hosting.md` & `deploy/stagemanifest.service.example`):**
  - Document all environment variables (`HOST`, `PORT`, `DATA_DIR`, `PUBLIC_ORIGIN`, `CLIENT_IP_HEADER`, `TRUSTED_PROXY_CIDRS`, `INSTANCE_TIMEZONE`, `INSTANCE_CURRENCY`, `TURNAROUND_BUFFER_HOURS`, `MAX_UPLOAD_MB`), reverse-proxy/CDN checklist (cache exclusions, Bearer API passthrough, origin firewalling), backup scheduling with `stagemanifest backup --out <dir> --verify`, and a minimal vendor-neutral `deploy/stagemanifest.service.example`.
  - _(Actual host deployment scripts, TLS/CDN dashboard rules, firewall timers, and production Snipe-IT cutover runbook live in the operator's separate infrastructure repo.)_

---

## 10. Post-v1 Roadmap (Deferred Cleanly)

> See [roadmap.md](roadmap.md) for the consolidated, prioritized roadmap combining remaining v1 polish, the v2 Live-Sound Production Workbench (richer Snipe-IT specs, first-class cables/snakes, event patch lists, and interactive stage plots), and the v3+ items below.

- **Offline Write Queue:** Client-side `pending_mutations` outbox (`applied_mutations` dedupe, delta bulk counts, offline issue photo uploads) for multi-device offline check-in/check-out.
- **In-Browser Camera Scanning & QR Labels (v3):** Zero-dep in-house 1D Code128 scanline decoder (or native `BarcodeDetector` camera modal) and optional QR `/u/<tag>` label sheets.
- **Rich `.gll` / `.clf` / `.frd` Acoustic Parsing:** Shared `@foh/gll` package (published or provenance-checked vendor sync from `WebSoundTools`) for `.gll` spec auto-fill, `CaseGeometry` silhouettes, and measured export without attached `.wss-speaker.json`.
- **Event Patch Lists / Signal Chain (v2):** `event_patches` table over `item_models.ports_json` for input/stage patch sheets, connector/preamp validation, and length-aware cable & stage-to-FOH snake runs.
- **Unit-Level & Batch AI Enrichment (`E4`):** MCP tools for per-unit RF band enrichment and multi-model batch proposals.
- **Public Read-Only Gear Catalog:** Allowlisted `/api/public/catalog` projection + public UI filtered by `item_models.is_public = 1`.
- **Additional Operational Utilities:** External/sub-rented event lines, post-import model merge/bulk edit tools, full catalog CSV/JSON export, token-scoped iCal feed, app-level off-site R2/restic backup upload, and optional Passkeys/WebAuthn.
