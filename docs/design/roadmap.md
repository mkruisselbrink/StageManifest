# StageManifest Roadmap

Living roadmap combining remaining v1 polish from [implementation-plan.md](implementation-plan.md) with the v2 **Live-Sound Production Workbench** (richer specs & Snipe-IT fields, first-class cables & snakes, event patch lists, and interactive stage plots) and v3+ post-v1 items.

---

## Current Baseline (Completed)

- **Core & Importer (`@stagemanifest/core`, `@stagemanifest/snipeit-import`):** UUIDv7, exact money/weight/UTC dates, 9 AV category spec schemas, container/attachment tree + location derivation, Edmonds-Karp max-flow cable/RF readiness solver, sweep-line conflict detection, event state machine, Code128 SVG encoder, `.wss-speaker.json` / `.wss-project.json` codecs, and lossless Snipe-IT backup ZIP importer.
- **Backend & Agent Tooling (`@stagemanifest/server`, `@stagemanifest/mcp`):** Pure-TS Node 26 + `node:sqlite` REST API (Zod v4 validation, Hono HTTP/static layer, Drizzle ORM + generated SQL migrations), `scrypt` sessions, RBAC (`admin` / `crew`), scoped Bearer tokens, raw-binary attachments + blob GC, `stagemanifest` CLI (`user`, `import`, `backup`, `gc-blobs`), MCP server, and `sm-cli`.
- **Web App & UI Redesign (`@stagemanifest/state`, `@stagemanifest/pwa`, `@stagemanifest/ui`, `app/`):** URL-routed Lit PWA with Snipe-IT-style Inventory Dashboard, table-first Catalog + full tabbed Model Editor, All Assets table + full Unit Detail editor with inline Code128 barcode, Bulk Stock manager, Taxonomy admin, Containers, Kits, Events & Pack Mode, RF Overview, Issues, Valuation, Enrichment Review, Settings, read-only offline PWA, Playwright E2E, and visually verified Retina docs screenshots.

---

## Milestone 1 — Richer Specs, Snipe-IT Field Audit & First-Class Cables / Snakes (Completed)

> Implemented: read-only Model & Unit detail views with Edit toggle, Snipe-IT singular category & custom field backfill, category-aware `/catalog` columns & `<sm-spec-filter-bar>` facets, unified `InterconnectSpec` (`flying` / `chassis` ends, zero-length adapters/boxes, `coiled` flag), user-editable `signal_types` & `connector_types` registries in `/taxonomy`, category-level **Default Physical I/O Ports** with unported-model backfill, connector-first Cable & Physical I/O Port editors with a shared compact single-row **Signal Types** token combobox and numbered channel banks (`In 5–8`), `specs.custom` editing, auto-derived cable/box readiness capabilities from `specs.interconnect`, per-unit `specOverrides`, and `matchCableRunsToInventory`.

**Goal:** Make all imported AV specs (mixers/interfaces, mics, wireless, speakers, cables) genuinely browsable and editable, and upgrade cables & snakes into a structured signal/connector/length model.

### 1.1 Snipe-IT Custom Fields & Category-Aware Browsing

- **Snipe-IT `specs.custom` Audit:** Promote recurring AV fields from real Snipe-IT exports (e.g. mixer/interface I/O, channels, preamps, USB capture/playback, dimensions) into first-class typed fields in `CATEGORY_SPEC_SCHEMAS` and `SNIPEIT_CUSTOM_FIELD_MAP`.
- **Category-Aware Catalog Columns & Faceted Filters (`/catalog`):** When filtered to a category (e.g. _Mixers & Interfaces_, _Microphones_, _Wireless Systems_, _Cables_), dynamically render category-specific spec columns (`Preamps`, `Inputs`, `Outputs`, `USB / Rec`, `RF Band`, `Signal`, `Interconnect`) and faceted filter chips (`<sm-spec-filter-bar>`).
- **Per-Unit `specOverrides` Editor (`/u/:tag`):** Display inherited model specs alongside editable unit-level overrides (so per-asset differences like RF band or custom notes are visible and editable on every unit).
- **Custom Spec Editor (`/models/:id`):** Allow adding/editing/removing arbitrary `specs.custom` key-value entries directly in the AV Specs tab.

### 1.2 First-Class Cable & Snake Domain Model

Unified physical `InterconnectSpec` covering single cables, adapters/breakouts, analog snakes/subsnakes, and CAT-box snakes without redundant role flags:

- **User-Editable Registries (`/taxonomy`):** Starter registries seeded into SQLite for `signal_types` (`<domain>-<medium/protocol>`, including analog/digital audio, MADI optical/coax, AES50, Dante, SLink, Ethernet, DMX, MIDI, AC/DC power, RF coax, SDI/HDMI, USB) and `connector_types` (explicit `-m`/`-f` gender, clean `matesWith`, and caution `warnMatesWith` pairs).
- **Explicit Ends (`endA`, `endB`) & Physical Properties:**
  - Each end describes `{ form: 'flying' | 'chassis', connectors: [{ connectorType, count }] }` plus `lengthFt` / `lengthM` (with `0` for zero-length adapters & boxes) and `coiled?: boolean`.
  - **Adapters / Breakouts:** Zero-length or short `flying` ↔ `flying` interconnects (e.g. `1× trs-3.5-m` ↔ `2× xlr-3m`).
  - **Analog Snakes / Subsnakes:** `lengthFt` > 0 with a `chassis` stagebox end (e.g. `6× xlr-3f + 2× xlr-3m`) ↔ `flying` fanout end (`6× xlr-3m + 2× xlr-3f`).
  - **CAT-Box Snakes (3-piece link):** Zero-length `chassis` boxes (`1× ethercon-f` ↔ `4× xlr-3f` or `4× xlr-3m`) linked across any shielded Cat5e/6A EtherCON cable run.
- **Model Ports (`ports_json`) & Auto-Derived Readiness:** Non-cable gear exposes `Physical I/O Ports` (`ports_json`) for patching and stage plots while cable models hide redundant `Physical I/O Ports` and automatically derive readiness capabilities (`xlr-cable`, `trs-cable`, `nl4-speaker-cable`, `adat-toslink`, `shielded-cat6`, `iec-c13-power`, `powercon-power`, `cat-box-send`, `cat-box-return`) directly from `specs.interconnect`.
- **Length-Aware Cable Matcher (`matchCableRunsToInventory`):** Allocates shortest-sufficient matching cables against packed/available stock (longest runs first), flagging `too_short`, `missing`, connector mating warnings, and `oversized_warning`.

---

## Milestone 2 — Event Input/Output Patch Lists, Multi-Act / Festival Patches & Hardware Validation (Completed)

> Implemented: first-class `event_acts` (including unique live-linked `festival_base`), multi-hop `event_patch_devices` (`mixer | subsnake | stagebox` with default upstream channel offsets and trunk lengths), `event_input_patches` & `event_output_patches` (Drizzle migrations `0003_event_patch_lists.sql` + `0004_patch_override_uniques.sql`), unified `STAND_TYPES` vocabulary shared across `Stands` catalog models and Patch Lists plus structured `sharedStandWithPatchId` and free-form `standNote`, one-click `+ Add Stereo Pair`, hybrid inline editing + **Patch Row Details** modal (ownership, changeover mode, custom multi-hop overrides), side-by-side **Festival Changeover Matrix**, cross-act peak inventory/stand/cable solver (`computeEventPatchRollup`) with checkbox **Rollup & Sync**, **Two-Tier Cable Readiness** suppression in `solveEventReadiness` (zero double-counting), 18-code live hardware validation (`validateEventPatches`), dedicated `@media print` Patch Sheet, `on_site` admin soundcheck editing, pinned offline crew read-only access, `get_event_patch_sheet` MCP tool, and full **CUJ-13** verification with visually inspected Retina screenshots.

**Goal:** Give every event structured Input & Output Patch Sheets—supporting single-act gigs, multi-act bills, and festival patches—tied directly to packed gear, subsnakes, mixer/interface I/O, and event-level stand planning.

### 2.1 Data Model & API (`event_acts`, `event_patch_devices`, `event_input_patches`, `event_output_patches`)

- SQLite migrations (`0003_event_patch_lists.sql` + `0004_patch_override_uniques.sql`) adding:
  - **`event_acts`:** Ordered sets/acts belonging to one event (defaulting to a single main act for simple gigs, with an optional unique **`festival_base`** house-patch layer for multi-act festivals/showcases).
  - **`event_patch_devices`:** Named mixers, digital stageboxes, and subsnakes/CAT-boxes per event (`role: 'mixer' | 'stagebox' | 'subsnake'`) with optional `assigned_unit_id`, `upstream_device_id`, `upstream_start_channel` / `upstream_return_start_channel`, and `trunk_length_ft`.
  - **`event_input_patches` & `event_output_patches`:** Per-act input and output rows referencing `item_models` and `event_patch_devices` (plus optional `routing_hops_json` multi-hop overrides), `cable_model_id`, `cable_length_ft`, `phantom_48v`, event-level **`stand_type`** (`none` / `tall_boom` / `short_boom` / `low_kick` / `straight` / `extra_tall` / `clip_clamp` / `stereo_bar` / `desktop` / `speaker` / `laptop` / `custom`) + structured `shared_stand_with_patch_id` + free-form `stand_note`, `gear_owner` / `stand_owner` / `destination_owner` (`ours` / `artist` / `venue`), `changeover_mode` (`reusable` / `shared_house` / `dedicated_prewired`), live-linked `base_patch_id` + `override_action` (`replace` / `unused`), and `notes`.
- REST endpoints: `GET /api/events/:id/patch-sheet`, `GET /api/events/:id/patch-rollup`, `POST /api/events/:id/patch-rollup/sync`, `POST/PATCH/DELETE /api/events/:id/acts`, `POST /api/events/:id/acts/:actId/clone`, `POST/PATCH/DELETE /api/events/:id/patch-devices`, and `POST/PATCH/DELETE /api/events/:id/acts/:actId/inputs` + `/outputs` (with validation returned on both `/patch-sheet` and `/patch-rollup`).

### 2.2 Patch List UI, Festival Patch & Cross-Act Inventory Smarts (`/events/:id` → `Patch List` tab)

- **Multi-Act & Festival Patch Switcher:** Switch between acts on an event (e.g. _Festival House Base_, _Act 1: Opener_, _Act 2: Headliner_), clone an act's patch as a starting point, or lock fixed festival house channels (drums, bass, house wedges, shared stereo DIs) while letting each act override/re-patch guest channels.
- **Input Patch Table:** `Ch` | `Source` | `Mic / DI` | `48V` | `Stand / Mount` | `Stage / Signal Chain` | `Len (ft)` | `Notes` | `Actions`.
- **Output / Mix Table:** `Out` | `Bus / Mix` (`Main L/R`, `Sub`, `Aux 1–N`, `IEMs`) | `Console Output` | `Return Chain` | `Destination Gear` | `Len (ft)` | `Notes` | `Actions`.
- **Event-Level Stand Planning (Not Hard Mic Requirements):** Stands are planned per patch row (`None / Handheld`, `Tall Boom`, `Short Boom`, `Extra-Tall / Light Stand`, `Straight / Round-Base`, `Low / Kick`, `Clip / Rim Clamp`, `Desktop / Table`, `Custom`, plus structured shared-stand links and free-form rigging notes) rather than forced on every microphone model—so handheld vocal mics, clamped drum mics, and mics swapped between sets never trigger false shortfalls.
- **Smart Cross-Act Total Needed Solver:** Analyzes all acts on an event to calculate the **total peak gear, mic, stand, cable, subsnake, and console channel inventory needed across the entire event**:
  - Automatically computes **peak concurrent demand** (`max` across sequential acts) for reusable gear like mics, stands, and DIs while respecting pinned/dedicated changeover rigs or simultaneous festival slots (`union` when marked "pre-wired / no swap between acts").
  - Surfaces a one-click **"Sync Selected to Event Pack List"** preview modal showing exact deltas (e.g. _"Act 1 needs 4× SM58 + 3 tall booms; Act 2 needs 3× SM58 + 5 tall booms → Event total peak: 4× SM58, 5 tall booms"_).
- **Live Hardware Validation:**
  - Checks per-act and combined festival channel counts against the event's mixer/interface + stagebox specs (`preampCount`, `monoInputs`, `stereoInputs`, `outputCount`).
  - Checks subsnake/stagebox channel collisions and over-subscription.
  - Flags signal/connector mismatches (e.g. condenser mic patched without 48V, speaker-level vs. line-level mismatch, gender turnaround needed).
- **Printable Patch Sheets (`@media print`):** Clean standalone crew/venue patch sheet per act (with Multi-Hop Topology, Input Patch, Output/Mix Patch, Event Stand & Rigging Summary, and multi-act **Festival Changeover Matrix** covering both Inputs and Outputs/Mixes).

---

## Milestone 3 — Interactive 2D Stage Plot Canvas, Power Budgeting & Cable Run Verifier

**Goal:** Let you create, import/annotate, and verify one or more real-world stage plots per event—with routed signal **and** power wiring, live AC circuit load budgeting, and cable run verification synced with the Patch List and Pack List.

### 3.1 Data Model & Storage (`event_stage_plots`)

- New SQLite migration storing **one or more stage plots per event** (linked optionally to an `event_act_id` or marked as a shared Festival Base plot with per-act overlays): `dimensions_ft`, optional `underlay_attachment_id`, `scale_calibration` two-point reference, `nodes[]`, `power_drops[]` (`label`, `voltage`, `breaker_amps`), `cable_runs[]` (signal and power polylines with waypoints, `slack_percent` / `slack_ft`).
- Extend model specs/ports with optional electrical draw metadata (`powerWatts` / `powerAmps`, `outletCount` & `maxAmps` for strips/quad boxes/PDUs) so power budgeting pulls directly from catalog models.
- REST endpoints: `GET/POST/PUT/DELETE /api/events/:id/stage-plots` + `GET /api/events/:id/stage-plots/verify` (per-plot and cross-act aggregated signal + power verification).

### 3.2 Interactive SVG Stage Plot UI (`/events/:id` → `Stage Plot` tab)

- **Zero-Dep Interactive SVG Canvas:** Pan/zoom, snap-to-grid, toggleable layers (`Stage / Performers`, `Audio & Signal`, `AC Power & Circuits`, `Festival Base`), and crisp vector export (SVG / print PDF).
- **Multi-Act & Festival Base Plots:** Create a separate stage plot per act/changeover—or author a shared **Festival Base Plot** (fixed PA, FOH, venue power drops, house stageboxes/backline) that each act plot inherits and overlays its own performers, mics, wedges, and cable/power drops onto.
- **Create or Import & Annotate:**
  - Start from a dimensioned stage rectangle (`width × depth` + FOH position), **or**
  - Upload an existing venue floorplan or band advancing stage plot (PNG/JPG/PDF) as a background underlay and calibrate a 2-point scale bar (e.g. _"this span = 24 ft"_) to annotate directly on top of it.
- **Stage Nodes:** Drag-and-drop performers/risers/instruments, mics/DIs, wedges/mains/subs, **venue power drops**, **power strips / quad boxes / rack PDUs**, subsnakes, racks/stageboxes, and FOH console — linked to Event gear items and Patch List rows.
- **Routed Signal Cable Runs (Polylines):**
  - Draw cable runs with optional waypoints (e.g. around stage edges) from any source → subsnake/stagebox → FOH, or FOH/amp → speaker.
  - Automatically calculates routed distance + configurable slack margin (e.g. `+5 ft` or `+15%`).
  - **Live Signal Run Verification Badges:**
    - **Length Check:** Verifies packed (or available) inventory has a cable of matching type long enough for the run (`matchCableRunsToInventory`, aggregating peak cable lengths needed across acts).
    - **Connector & Signal Check:** Validates `endA`/`endB` connectors and `signalType` between endpoints (or flags needed adapters/turnarounds/DIs).
    - **Subsnake Capacity Check:** Verifies channel count and send/return direction on every subsnake/CAT-box.
- **First-Class Power Budgeting & Power Wiring:**
  - Place labeled **Venue Power Drops / Circuits** on the canvas (e.g. `SL 20A / 120V`, `SR 20A / 120V`, `FOH 15A / 120V`, or `16A / 230V`).
  - Route AC power trees from venue drops → heavy-gauge extension cords → quad boxes / power strips / rack PDUs → powered speakers, mixers, racks, pedalboards, and `powerCON` blue→grey link-thru daisy-chains.
  - **Live Electrical Load & Power Cable Verification:**
    - Sums watts and amps per circuit (and per strip/extension cord) with **80% continuous load amber warnings** (e.g. `> 16A` on a `20A` circuit) and **100% breaker overload red alerts**.
    - Verifies **outlet counts** on every quad box / power strip / PDU.
    - Verifies exact **power cord & extension cord lengths + connectors** (`IEC C13`, `powerCON Blue/Grey/TRUE1`, `NEMA 5-15`) against event stock.
- **Bi-Directional Sync, Two-Tier Readiness & Export:**
  - Updating a cable run on the canvas updates the corresponding Patch List row (and vice versa).
  - **Two-Tier Cable Readiness:** Simple events without a patch list or stage plot keep using lightweight count-based readiness (`solveEventReadiness`); once routed signal or power runs exist on an event, exact run-level verification supersedes raw cable counts for those categories so cables are never double-counted.
  - **Advancing Packet (`@media print`):** Multi-page advancing packet with Stage Plot(s) + Power Circuit Schedule + Input/Output Patch List(s).
  - Optional speaker-position sync with `.wss-project.json` (`WebSpeakerSim`).

---

## Milestone 4 — Remaining v1 Polish & Operational Completeness

Completed items from [implementation-plan.md](implementation-plan.md):

- **Model & Unit Detail Enhancements:** Wired `<sm-speaker-acoustics-card>` (FR & H/V polar SVG plots + "Apply Specs"), inline manual previews, and per-unit / per-model **Activity Timelines**.
- **Event Plan & Pack Mode Completeness:** Shipped `event_container_overrides` child exclude/restore controls, searchable **Apply Kit** picker, `.wss-project.json` **Import** & **Export**, explicit bulk pool picker in Pack Mode, and printable **Standard Grid**, **Avery 5160**, and **Thermal Roll (`2.25″ × 1.25″`)** Code128 label sheets.
- **Automated CUJ Verification:** 13 end-to-end Critical User Journeys with visually verified Retina screenshots covering Inventory, Interconnects, Event Pack Mode, Event Patch Lists & Festival Changeover Matrix, Admin & Crew RBAC, cost/receipt redaction, offline venue mode, enrichment approval, container moves, mobile viewports, and dark mode.
- **MCP Enrichment & Staged Attachment Approval (`@stagemanifest/mcp`):** Exposed `get_catalog_taxonomy` (categories, manufacturers, signal/connector registries, and canonical spec schemas) and `propose_model_attachment` (staging manuals, datasheets, photos, `.wss-speaker.json`, and other model attachments under `catalog:enrich` for admin preview & selective approval in `/enrichment`), plus split DC Barrel 5.5×2.1 mm and 5.5×2.5 mm standard & locking connector defaults.

Remaining small operational polish items:

- **Custom Thermal Label Dimensions:** Optional user-configurable width/height/margin inputs on the Thermal Roll label preset for non-standard Brother/Dymo/Zebra stock.
- **Expanded Standalone Playwright E2E Suite:** Mirror key CUJ assertions (`crew` RBAC, offline mode, enrichment approval) inside `npm run test:e2e`.
- **Drizzle ORM v1.0 Driver Swap:** Once `drizzle-orm` v1.0 ships stable with official `drizzle-orm/node-sqlite` support, remove the custom `packages/server/src/db/node-sqlite-driver.ts` shim and wire `packages/server/src/db/adapter.ts` directly to the upstream driver (see [server-stack.md](server-stack.md)).

---

## Milestone 5 — Post-v1 / v3+ Long-Term Roadmap

Deferred cleanly from Section 10 of [implementation-plan.md](implementation-plan.md):

- **Offline Write Queue:** Client-side `pending_mutations` outbox (`applied_mutations` dedupe, delta bulk counts, offline issue photo uploads) for multi-device offline check-in/out at venues without cell service.
- **In-Browser Camera Scanning & QR Labels:** Zero-dep in-house 1D Code128 scanline decoder (or native `BarcodeDetector` camera modal) plus optional QR `/u/<tag>` label sheets.
- **Rich `.gll` / `.clf` / `.frd` Acoustic Parsing:** Shared `@foh/gll` package (synced from `WebSoundTools`) for `.gll` spec auto-fill, `CaseGeometry` silhouettes, and measured export without a pre-exported `.wss-speaker.json`.
- **Unit-Level & Batch AI Enrichment:** `@stagemanifest/mcp` tools for per-unit RF band enrichment and multi-model batch proposals.
- **Public Read-Only Gear Catalog:** Allowlisted `/api/public/catalog` projection + public UI filtered by `item_models.is_public = 1`.
- **Additional Operational Utilities:** External/sub-rented event lines, post-import model merge & bulk-edit tools, full catalog CSV/JSON export, token-scoped iCal feed, app-level off-site R2/restic backup upload, and optional Passkeys/WebAuthn.
