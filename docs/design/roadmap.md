# StageManifest Roadmap

Living roadmap combining remaining v1 polish from [implementation-plan.md](implementation-plan.md) with the v2 **Live-Sound Production Workbench** (richer specs & Snipe-IT fields, first-class cables & snakes, event patch lists, and interactive stage plots) and v3+ post-v1 items.

---

## Current Baseline (Completed)

- **Core & Importer (`@stagemanifest/core`, `@stagemanifest/snipeit-import`):** UUIDv7, exact money/weight/UTC dates, 9 AV category spec schemas, container/attachment tree + location derivation, Edmonds-Karp max-flow cable/RF readiness solver, sweep-line conflict detection, event state machine, Code128 SVG encoder, `.wss-speaker.json` / `.wss-project.json` codecs, and lossless Snipe-IT backup ZIP importer.
- **Backend & Agent Tooling (`@stagemanifest/server`, `@stagemanifest/mcp`):** Pure-TS Node 26 + `node:sqlite` REST API (Zod v4 validation, Hono HTTP/static layer, Drizzle ORM + generated SQL migrations), `scrypt` sessions, RBAC (`admin` / `crew`), scoped Bearer tokens, raw-binary attachments + blob GC, `stagemanifest` CLI (`user`, `import`, `backup`, `gc-blobs`), MCP server, and `sm-cli`.
- **Web App & UI Redesign (`@stagemanifest/state`, `@stagemanifest/pwa`, `@stagemanifest/ui`, `app/`):** URL-routed Lit PWA with Snipe-IT-style Inventory Dashboard, table-first Catalog + full tabbed Model Editor, All Assets table + full Unit Detail editor with inline Code128 barcode, Bulk Stock manager, Taxonomy admin, Containers, Kits, Events & Pack Mode, RF Overview, Issues, Valuation, Enrichment Review, Settings, read-only offline PWA, Playwright E2E, and visually verified Retina docs screenshots.

---

## Milestone 1 — Richer Specs, Snipe-IT Field Audit & First-Class Cables / Snakes (Completed)

> Implemented: read-only Model & Unit detail views with Edit toggle, Snipe-IT singular category & custom field backfill (`0002_interconnect_registries`), category-aware `/catalog` columns & `<sm-spec-filter-bar>` facets, unified `InterconnectSpec` (`flying` / `chassis` ends, zero-length adapters/boxes, no `cableRole`), user-editable `signal_types` & `connector_types` registries in `/taxonomy`, Model `ports_json` & `specs.custom` editing, per-unit `specOverrides`, and `matchCableRunsToInventory`.

**Goal:** Make all imported AV specs (mixers/interfaces, mics, wireless, speakers, cables) genuinely browsable and editable, and upgrade cables & snakes into a structured signal/connector/length model.

### 1.1 Snipe-IT Custom Fields & Category-Aware Browsing

- **Snipe-IT `specs.custom` Audit:** Inspect any unmapped custom fields from real Snipe-IT exports and promote recurring AV fields (e.g. mixer/interface I/O, channels, bus counts, phantom power, dimensions) into first-class typed fields in `CATEGORY_SPEC_SCHEMAS` and `SNIPEIT_CUSTOM_FIELD_MAP`.
- **Category-Aware Catalog Columns & Faceted Filters (`/catalog`):** When filtered to a category (e.g. _Mixers & Interfaces_, _Microphones_, _Wireless Systems_, _Cables_), dynamically render category-specific spec columns (`Preamps`, `Mono/Stereo In`, `Outputs`, `USB`, `RF Band`, `Length`, `Connectors`) and faceted filter chips (`<sm-spec-filter-bar>`).
- **Per-Unit `specOverrides` Editor (`/u/:tag`):** Display inherited model specs alongside editable unit-level overrides (so per-asset Snipe-IT differences like RF band or custom notes are visible and editable on every unit).
- **Custom Spec Editor (`/models/:id`):** Allow adding/editing/removing arbitrary `specs.custom` key-value entries directly in the AV Specs tab.

### 1.2 First-Class Cable & Snake Domain Model

Upgrade the flat `cable` spec schema (`{ cableType, connectors[], lengthFt, channels }`) into a structured model supporting single cables, adapters/breakouts, analog snakes/subsnakes, and CAT-box snakes:

- **`cableRole`:** `'cable' | 'snake' | 'cat-snake-box' | 'adapter'`
- **`signalType`:** `'audio-mic-line' | 'audio-speaker' | 'audio-digital-aes' | 'audio-optical-adat' | 'network-cat' | 'power-ac' | 'power-dc' | 'rf-coax' | 'dmx' | 'midi' | 'usb' | 'video'`
- **Explicit Ends (`endA`, `endB`):**
  - Each end describes `{ connector, count, form }` where `form` is `'inline' | 'box' | 'fanout'` (e.g. `endA: { connector: 'xlr-f', count: 1, form: 'inline' }` → `endB: { connector: 'xlr-m', count: 1, form: 'inline' }`).
  - **Adapters / Breakouts:** e.g. `1× trs-3.5mm` → `2× xlr-m`.
  - **Analog Snakes / Subsnakes:** `lengthFt` / `lengthM`, `sendChannels`, `returnChannels`, `endA` (`box`, e.g. `12× xlr-f + 4× xlr-m`) ↔ `endB` (`fanout`, e.g. `12× xlr-m + 4× xlr-f`).
  - **CAT-Box Snakes (3-piece link):** Send/Return boxes (`cat-snake-box`, `endA: ethercon`, `endB: 4× xlr-f/m`) linked across any `network-cat` (shielded Cat6 / EtherCON) cable run of arbitrary length.
- **Model Ports (`ports_json`):** Expose an editor for `item_models.ports_json` on non-cable gear (mics, DIs, speakers, stageboxes, mixers) so source/destination connectors and signal types can be verified against cables.
- **Length-Aware Cable Readiness:** Extend the readiness solver to match length-constrained cable runs (e.g. _"needs 2× XLR ≥25 ft + 2× XLR ≥15 ft"_) against packed/available stock using shortest-sufficient allocation, warning when only oversized or too-short cables are packed.

---

## Milestone 2 — Event Input/Output Patch Lists & Hardware Validation

**Goal:** Give every event a structured Input & Output Patch Sheet tied directly to the event's packed gear, subsnakes, and mixer/interface I/O.

### 2.1 Data Model & API (`event_patches`)

- New SQLite migration adding `event_patches` (inputs & outputs per event, referencing `event_items`, optional `subsnake_item_id` + `subsnake_channel`, `mixer_item_id` + `mixer_channel`, `cable_model_id`, `length_ft_needed`, `phantom_48v`, `stand_needed`, `notes`).
- REST endpoints: `GET/PUT/POST/PATCH/DELETE /api/events/:id/patches` + `GET /api/events/:id/patch-validation`.

### 2.2 Patch List UI (`/events/:id` → `Patch List` tab)

- **Input Patch Table:** `Ch #` | `Source / Instrument` | `Mic / DI (Event Gear)` | `48V` | `Stand` | `Subsnake / Stagebox Ch` | `Console Input Ch` | `Cable Run` | `Notes`.
- **Output / Mix Table:** `Bus / Mix` (`Main L/R`, `Sub`, `Aux 1–N`, `IEMs`) | `Destination Speaker / IEM` | `Stagebox / Snake Return` | `Cable Run` | `Notes`.
- **Live Hardware Validation:**
  - Checks total patched mic/line channels and outputs against the event's mixer/interface + stagebox specs (`preampCount`, `monoInputs`, `stereoInputs`, `outputCount`).
  - Checks subsnake/stagebox channel collisions and over-subscription.
  - Flags signal/connector mismatches (e.g. condenser mic patched without 48V, speaker-level vs. line-level mismatch, gender turnaround needed).
- **Printable Patch Sheet (`@media print`):** Clean crew/venue patch sheet printable standalone or appended to the Event Pack Sheet.

---

## Milestone 3 — Interactive 2D Stage Plot Canvas & Cable Run Verifier

**Goal:** Let you create, import/annotate, and verify real-world stage plots with routed cable runs that stay in sync with the Patch List and Pack List.

### 3.1 Data Model & Storage (`event_stage_plots`)

- New SQLite migration storing per-event stage plot state (`dimensions_ft`, optional `underlay_attachment_id`, `scale_calibration` two-point reference, `nodes[]`, `cable_runs[]` with waypoints, `slack_percent` / `slack_ft`).
- REST endpoints: `GET/PUT /api/events/:id/stage-plot` + `GET /api/events/:id/stage-plot/verify`.

### 3.2 Interactive SVG Stage Plot UI (`/events/:id` → `Stage Plot` tab)

- **Zero-Dep Interactive SVG Canvas:** Pan/zoom, snap-to-grid, crisp vector export (SVG / print PDF).
- **Create or Import & Annotate:**
  - Start from a dimensioned stage rectangle (`width × depth` + FOH position), **or**
  - Upload an existing venue floorplan or band advancing stage plot (PNG/JPG/PDF) as a background underlay and calibrate a 2-point scale bar (e.g. _"this span = 24 ft"_) to annotate directly on top of it.
- **Stage Nodes:** Drag-and-drop performers/risers/instruments, mics/DIs, wedges/mains/subs, power drops, subsnakes, racks/stageboxes, and FOH console — linked to Event gear items and Patch List rows.
- **Routed Cable Runs (Polylines):**
  - Draw cable runs with optional waypoints (e.g. around stage edges) from any source → subsnake/stagebox → FOH, or FOH/amp → speaker.
  - Automatically calculates routed distance + configurable slack margin (e.g. `+5 ft` or `+15%`).
  - **Live Run Verification Badges:**
    - **Length Check:** Verifies packed (or available) inventory has a cable of matching type long enough for the run.
    - **Connector & Signal Check:** Validates `endA`/`endB` connectors and `signalType` between endpoints (or flags needed adapters/turnarounds/DIs).
    - **Subsnake Capacity Check:** Verifies channel count and send/return direction on every subsnake/CAT-box.
- **Bi-Directional Sync & Export:**
  - Updating a cable run on the canvas updates the corresponding Patch List row (and vice versa).
  - **2-Page Advancing Packet (`@media print`):** Page 1 = Stage Plot + Legend, Page 2 = Input & Output Patch List.
  - Optional speaker-position sync with `.wss-project.json` (`WebSpeakerSim`).

---

## Milestone 4 — Remaining v1 Polish & Operational Completeness

Smaller items from [implementation-plan.md](implementation-plan.md) to finish cleanly alongside or between Milestones 1–3:

- **Model & Unit Detail Enhancements:**
  - Wire `<sm-speaker-acoustics-card>` (FR & H/V polar SVG plots + "Apply Specs") and inline PDF preview into the Model Detail `Files & Acoustics` tab.
  - Add per-unit & per-model **Activity Timeline** on `/u/:tag` and `/models/:id`.
- **Event Plan & Pack Mode Completeness:**
  - UI controls for `event_container_overrides` (exclude/swap individual children inside a packed rack/case).
  - One-click **Apply Kit** picker in Event Plan tab and `.wss-project.json` **Import** dialog (export already implemented).
  - Explicit bulk pool picker in Pack Mode when a model has stock in multiple locations/containers.
- **Label Printing Templates:**
  - Configurable Code128 label sheet layout settings (`@page` size, columns, label width/height, margins) supporting both Avery-style sheets and Brother/Dymo/Zebra thermal printers.
- **Expanded E2E Coverage:**
  - Playwright E2E coverage for `crew` vs. `admin` RBAC (cost redaction), read-only offline mode + `401` re-login cache preservation, Snipe-IT CLI import round-trip, and MCP enrichment proposal approval.
- **Drizzle ORM v1.0 Driver Swap:**
  - Once `drizzle-orm` v1.0 ships stable with official `drizzle-orm/node-sqlite` support, remove the custom `packages/server/src/db/node-sqlite-driver.ts` shim and wire `packages/server/src/db/adapter.ts` directly to the upstream driver (see [server-stack.md](server-stack.md)).

---

## Milestone 5 — Post-v1 / v3+ Long-Term Roadmap

Deferred cleanly from Section 10 of [implementation-plan.md](implementation-plan.md):

- **Offline Write Queue:** Client-side `pending_mutations` outbox (`applied_mutations` dedupe, delta bulk counts, offline issue photo uploads) for multi-device offline check-in/out at venues without cell service.
- **In-Browser Camera Scanning & QR Labels:** Zero-dep in-house 1D Code128 scanline decoder (or native `BarcodeDetector` camera modal) plus optional QR `/u/<tag>` label sheets.
- **Rich `.gll` / `.clf` / `.frd` Acoustic Parsing:** Shared `@foh/gll` package (synced from `WebSoundTools`) for `.gll` spec auto-fill, `CaseGeometry` silhouettes, and measured export without a pre-exported `.wss-speaker.json`.
- **Unit-Level & Batch AI Enrichment:** `@stagemanifest/mcp` tools for per-unit RF band enrichment and multi-model batch proposals.
- **Public Read-Only Gear Catalog:** Allowlisted `/api/public/catalog` projection + public UI filtered by `item_models.is_public = 1`.
- **Additional Operational Utilities:** External/sub-rented event lines, post-import model merge & bulk-edit tools, full catalog CSV/JSON export, token-scoped iCal feed, app-level off-site R2/restic backup upload, and optional Passkeys/WebAuthn.
