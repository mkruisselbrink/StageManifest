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

## Milestone 3 — Interactive 2D Stage Plot Canvas, Power Budgeting & Cable Run Verifier ✅ Completed

**Goal:** Let you create, import/annotate, and verify one or more real-world stage plots per event—with routed signal **and** power wiring, live AC circuit load budgeting, and cable run verification synced with the Patch List and Pack List.

### 3.1 Data Model & Storage (`event_stage_plots`)

- SQLite migrations (`0005_event_stage_plots.sql`, `0007_stage_plot_margins.sql`) storing **1:1 stage plots per `event_acts`** (including automatic `festival_base` inheritance with per-act overrides, suppressions, and dangling-run filtering): `width_ft`, `depth_ft`, `foh_depth_ft`, off-stage `left_wing_ft` / `right_wing_ft` / `backstage_depth_ft`, `display_unit` (`ft` / `m`), `grid_size_ft`, optional `underlay_attachment_id` + 2-point `underlay_config_json`, `nodes_json` (with 3D `elevationFt` and optional `manualPowerWatts`), `power_drops_json` (`label`, `voltage`, `breakerAmps`, `connectorType`, `outletCount`, `circuitLabel`), and `cable_runs_json` (signal & AC power polylines with waypoints, `verticalExtraFt`, `slackPercent`/`slackFt`, `quantity` + `linkedInputPatchIds` cable bundles, `cordOwner`, and `{ kind: 'run_tap' }` multi-tap stringer branches).
- Extended `ModelSpecs` with universal optional AC ratings (`acPowerWatts`, `acPowerAmps`, `acMaxAmps`) and `InterconnectSpec` with optional `midTaps` for multi-tap stage stringers — deriving AC outlet counts and connectors directly from `ItemModel.ports` and `InterconnectSpec` with zero redundant schema.
- REST endpoints: `GET /api/events/:id/stage-plots`, `GET /api/events/:id/stage-plots/verify`, `PUT/DELETE /api/events/:id/acts/:actId/stage-plot` (with transactional bi-directional Patch List cable/trunk length auto-sync), and `POST /api/events/:id/acts/:actId/stage-plot/import-wss` (`.wss-project.json` speaker-position import), wired into Event Readiness and Offline Event Bundles.

### 3.2 Interactive SVG Stage Plot UI (`/events/:id` → `Stage Plot` tab)

- **Zero-Dep Interactive SVG Canvas:** Zoom, snap-to-grid, pointer-capture drag & keyboard arrow-key nudging, compact hardware symbols with upright label pills, shared-stand stereo grouping + co-located `×N` **"At this spot"** stack switcher, toggleable layers (`Stage`, `Signal`, `AC Power`, `Festival Base`), inline legend, `ft`/`m` display toggle, debounced auto-save with preserved Undo/Redo, and crisp deterministic SVG export.
- **Create or Import & Annotate:** Dimensioned stage + off-stage wings/backstage + Audience/FOH layout, or raster/vector floorplan underlay (`PNG`/`JPG`/`WebP`/`SVG`) with 2-point scale calibration, plus **Place from Patch List** tray and one-click **Sync WSS Speakers**.
- **3D Verticality, Cable Bundles & Live Verification:** Accounts for endpoint elevations (`elevationFt`, auto-suggested from stand type) and mid-run vertical detours (`verticalExtraFt`) + slack, double-click segment bend insertion with top-layer handles, first-class `N×` stereo/loom cable bundles (with `N×` inventory matching, multi-channel Patch List length sync, editable channel chips, and **Split into N Runs**), parallel-run bowing + **"Between these endpoints"** switcher, selection halo, and `Horiz + Vert + Slack = Total` inspector breakdown.
- **First-Class AC Power Budgeting:** Labeled venue power drops, power strips/PDUs, `powerCON` link-thru, and multi-tap stage stringers with 80% continuous amber warnings, 100% breaker/strip overloads, outlet & connector checks, and Two-Tier Cable Readiness (`power-ac`) integration.
- **Split Printable Advancing Packet (`@media print`):** Configurable print modal independently toggling **Stage & Mic Setup Plot**, **Power & Signal Backbone Plot**, **AC Power Circuit Schedule**, and **Input/Output Patch Sheet & Festival Changeover Matrix**, verified end-to-end by **CUJ-14**.

---

## Milestone 4 — Remaining v1 Polish & Operational Completeness

Completed items from [implementation-plan.md](implementation-plan.md):

- **Model & Unit Detail Enhancements:** Wired `<sm-speaker-acoustics-card>` (FR & H/V polar SVG plots + "Apply Specs"), inline manual previews, and per-unit / per-model **Activity Timelines**.
- **Event Plan & Pack Mode Completeness:** Shipped `event_container_overrides` child exclude/restore controls, searchable **Apply Kit** picker, `.wss-project.json` **Import** & **Export**, explicit bulk pool picker in Pack Mode, and printable **Standard Grid**, **Avery 5160**, and **Thermal Roll (`2.25″ × 1.25″`)** Code128 label sheets.
- **Automated CUJ Verification:** 14 end-to-end Critical User Journeys with visually verified Retina screenshots covering Inventory, Interconnects, Event Pack Mode, Event Patch Lists & Festival Changeover Matrix, Interactive 2D Stage Plots & AC Power Budgeting, Admin & Crew RBAC, cost/receipt redaction, offline venue mode, enrichment approval, container moves, mobile viewports, and dark mode.
- **UX & Workflow Ergonomics (E1–E4):** Live client-side Stage Plot verification, Undo/Redo (`Cmd/Ctrl+Z`), interactive polyline waypoints, **Place All** + **Auto-Route Signal**, **+ Sync Power Items to Pack**, Advancing Packet act selector, smart `?tab=` URL persistence + active-event Pack tab default, 5-step lifecycle stepper + `Packed & Ready` safety guard, native `BarcodeDetector` camera scan + audio/haptic feedback + atomic `Pack + Contents` batching, inline creatable pickers (`+ Create "<name>"`), **Save & Add Another**, **Duplicate Model** / **Duplicate Kit**, per-tab Model editing, Bulk/Containers/Assets/Taxonomy search & batch Move, mobile responsive cards, and configurable **Company / Organization Name** print branding.
- **MCP Enrichment & Staged Attachment Approval (`@stagemanifest/mcp`):** Exposed `get_catalog_taxonomy` (categories, manufacturers, signal/connector registries, and canonical spec schemas) and `propose_model_attachment` (staging manuals, datasheets, photos, `.wss-speaker.json`, and other model attachments under `catalog:enrich` for admin preview & selective approval in `/enrichment`), plus split DC Barrel 5.5×2.1 mm and 5.5×2.5 mm standard & locking connector defaults.

Remaining small operational polish items:

- **Custom Thermal Label Dimensions:** Optional user-configurable width/height/margin inputs on the Thermal Roll label preset for non-standard Brother/Dymo/Zebra stock.
- **Expanded Standalone Playwright E2E Suite:** Mirror key CUJ assertions (`crew` RBAC, offline mode, enrichment approval) inside `npm run test:e2e`.
- **Drizzle ORM v1.0 Driver Swap:** Once `drizzle-orm` v1.0 ships stable with official `drizzle-orm/node-sqlite` support, remove the custom `packages/server/src/db/node-sqlite-driver.ts` shim and wire `packages/server/src/db/adapter.ts` directly to the upstream driver (see [server-stack.md](server-stack.md)).

---

## Milestone 5 — Post-v1 / v3+ Long-Term Roadmap

Deferred cleanly from Section 10 of [implementation-plan.md](implementation-plan.md) plus next-wave production workflow ideas:

### Near-Term Priorities ✅ Completed (5A–5D)

- **User-Editable Stand & Mount Types Taxonomy (5A):** ✅ Completed (`stand_types` SQLite migration `0008`, `/taxonomy` Stand Types CRUD tab, dynamic Patch List dropdowns, Stands catalog specs, and Stage Plot auto-elevation, verified by **CUJ-15**).
- **Transactional Model Merge & Targeted Bulk Edit (5B):** ✅ Completed (`GET /api/models/:id/merge-preview`, atomic `POST /api/models/:id/merge` with co-located bulk pool summation and blank spec fill, plus `POST /api/units/bulk-edit` on `/assets` and `POST /api/models/bulk-edit` on `/catalog`, verified by **CUJ-16** & **CUJ-17**).
- **Unit-Level & Batch AI Enrichment (5C):** ✅ Completed (first-class `unit_enrichment_proposals` + `unit_enrichment_proposal_attachments` migration `0009`, batch submit & batch review honoring per-card field/attachment checkboxes, 5 new MCP tools, and `/enrichment` **All / Models / Units** queue, verified by **CUJ-18**).
- **Shareable & Revocable Read-Only Links with Usage Tracking (5D):** ✅ Completed (`share_links` + `share_link_access_logs` migration `0010`, unauthenticated `GET /api/share/:token` with `Cache-Control: no-store`, bot-aware human view tracking, strict server-side cost/serial/note/single-act redaction, standalone `/share/:token` view with SVG export & print, **Share Link** modal on Events/Catalog/Assets, and `/settings` audit/revoke table, verified by **CUJ-19**).
  - **Event / Single-Act Advancing Views:** Scoped to a full event or a single `actId` (inheriting `festival_base` without exposing other acts' patches/notes), with per-link toggles for **Stage Plot(s)**, **Patch List**, **AC Power Schedule**, and **Pack List**, plus `@media print` & SVG export.
  - **Usage Metrics:** Track `access_count`, `last_accessed_at`, and lightweight access log entries (`accessed_at`, `user_agent`, requested section) with `Cache-Control: no-store` on share API responses so reverse proxies/CDNs do not swallow hit counts (avoiding reliance on raw client IP when behind proxies).
- **Model Merge & Targeted Bulk Edit Tools:**
  - **Transactional Model Merge (`/models/:id`):** Searchable **"Merge into another model…"** flow with an **Impact Preview** modal atomically repointing `asset_units`, co-located `bulk_stock` pools, `kit_items`, `event_items`, patch rows, attachments, and enrichment proposals.
  - **Targeted Bulk Edit:** Extend the `/assets` multi-select bar with batch **Status** and batch **Spec Override** (e.g., setting RF Band across selected wireless units), and add a lightweight `/catalog` multi-select bar for batch **Category**, **Manufacturer**, and **Apply Category Default Ports**.
- **User-Editable Taxonomy Audit:** Audit remaining hardcoded vocabularies and mappings (e.g., `STAND_TYPES`, speaker roles, spec enum options, and default category port/signal presets) and promote any user-extensible lists into editable `/taxonomy` registries so operators can adapt them to their own inventory without code changes.

### Next-Up Priorities (5E–5F)

- **Catalog Schema, Power Model, Bulk Delete & MCP Hardening (5E):** Pre-enrichment data-model, validation, and MCP upgrades derived from the live 136-model catalog audit:
  - **Typed / Structured Spec Fields & Backfill:** Replace free-text spec strings with flat numeric fields (with non-destructive migration/backfill parsing for existing Snipe-IT strings) and controlled `allowedValues`:
    - *Speakers (`speaker`):* `ampPowerWattsRms` / `ampPowerWattsPeak` (clearly separated from electrical `powerDrawWatts`), `coverageHorizontalDeg` / `coverageVerticalDeg` (for direct `WebSpeakerSim` handoff), and `freqMinHz` / `freqMaxHz`.
    - *Microphones (`microphone`):* `freqMinHz` / `freqMaxHz`, plus `allowedValues` on `micType` (`Dynamic`, `SDC`, `LDC`, `Electret`, `Ribbon`, `MEMS`), `pickupPatterns` (`Cardioid`, `Supercardioid`, `Hypercardioid`, `Omni`, `Figure-8`, `Lobar`), and `formFactor` (`Handheld`, `Pencil`, `Side Address`, `Boundary`, `Lavalier`, `Headworn`, `Miniature`, `Shotgun`).
    - *Wireless (`wireless`):* Numeric `rfMinMhz` / `rfMaxMhz` (enabling real numeric RF overlap checks in `get_rf_overview`), controlled `batteryType` (`AA`, `AAA`, `9V`, `BA 70`, `SB900`, `Internal Li-Ion`, `None`), plus optional handheld capsule fields (`capsuleModel`, `micType`, `pickupPatterns`) so wireless handheld transmitter + fitted capsule are modeled as one item.
    - *Mixers & Interfaces (`mixer_interface`):* Numeric `maxUsbSampleRateKhz` / `maxRecordSampleRateKhz` and numeric bit-depth (`usbBitDepth`, renamed `recordBitDepth` in `[16, 24, 32]`).
    - *Stands (`stand`):* Bind `standType` directly to the live SQLite `stand_types` registry and replace `height` with numeric `minHeightCm` / `maxHeightCm`.
  - **Unified Universal Power & Rack Traits + 4 New Category Schemas:**
    - *Universal `ModelSpecs` fields* (exposed in `get_catalog_taxonomy` and Model Specs UI): replace `acPowerWatts` with universal **`powerDrawWatts`** (automatic migration; applies equally to AC mains, DC/Hirose, USB, and battery-powered gear for both Stage Plot AC circuits and portable power-station budgeting), retain AC-only **`acPowerAmps`** (Amp fallback when datasheet omits Watts) and **`acMaxAmps`** (pass-through / strip / cord ampacity), and add **`rackUnits`** (`0.5`, `1`, `2`, `3`, `4`, etc.).
    - *New `specSchemas`:* `di_signal_processor` (`channels`, `active`, `phantomPowerRequired`, `padDb`, `groundLift`, `transformerIsolated`), `headphone` (`formFactor`, `backType`, `impedanceOhms`, `cableDetachable`), `case_rack` (`rackUnits`, `internalDepthCm`), and `power_battery` (`capacityWh`, `maxOutputWatts`, `batteryChemistry`, `bayCount`, `compatibleBatteryTypes`).
  - **Taxonomy Registry Additions (`signal_types` & `connector_types`):** Seed and migrate `audio-analog-headphone`, `audio-digital-avb`, `audio-bluetooth` signals plus `lemo-3-m`/`lemo-3-f`, `hdmi-mini-f`/`hdmi-micro-f`, `usb-mini-f`/`usb-micro-f`, and `hirose-4-m`/`hirose-4-f` connectors.
  - **`defaultPorts` & Schema Validation Guardrails:** Stop blindly stamping `category.defaultPorts` on import (keep as UI pre-fill on manual model creation or conditional on `formFactor`, flagging `formFactor` vs. `xlr-3m` mismatches), validate spec keys/types/`allowedValues` on save and in `/enrichment`, and surface unknown/stale spec keys as hygiene warnings in the UI so they can be cleaned up or moved to `specs.custom`.
  - **MCP & `/enrichment` Workflow Upgrades:** Add optional metadata cleanup fields (`proposedName`, `proposedModelNumber`, `proposedManufacturerId`, `proposedCategoryId`) to `propose_model_enrichment` and `/enrichment` review, expose `requirements` / `provides` / `providesInternally` item schemas + universal `ModelSpecs` fields in `get_catalog_taxonomy`, and enrich `search_models` with `attachmentKinds: string[]` plus optional audit filters (`missingDatasheet`, `missingPorts`, `missingWeight`, `hasNonSchemaSpecs`).
  - **Bulk Stock Pool & Bulk Model Deletion Fix:** Add `DELETE /api/bulk-stock/:id` (with UI remove action for unreferenced / `0`-qty pools) and update `DELETE /api/models/:id` to clean up unreferenced `quantity === 0` `bulk_stock` rows during hard-delete so unused bulk models can be permanently deleted instead of forced into archive.

- **Standalone Stage Plots & Inventory-Optional Production Design (5F):** Promote **Stage Plots** (and optionally **Patch Lists / Tech Riders**) to first-class standalone entities that do not require a dated `Event` or catalog inventory items—while keeping seamless one-click integration with `StageManifest`'s inventory when linked to an event.
  - **Schema & Core Decoupling:** Allow stage plots to exist independently of `events` / `event_acts` (nullable `event_id` / `act_id` or a first-class `stage_plots` entity with title, venue, notes, and template metadata) and relax `event_patch_devices.model_id` to optional. Ensure `@stagemanifest/core`'s `stage-plot` geometry, cable, and AC power verifiers operate cleanly with generic/manual specs (`modelId: null`, manual wattage, generic cable types/lengths) without emitting false inventory-shortfall errors when unlinked from an event.
  - **Top-Level Workspace (`/stage-plots`):** Dedicated list and editor for standalone plots (venue house plots, artist/band tech riders, reusable stage templates) supporting floorplan underlays, SVG export, printable advancing packets, and revocable read-only `share_links`.
  - **Event Cross-Linking & Templates:** Clone or attach any standalone stage plot into an Event Act (and save an Event's stage plot back as a reusable standalone template), immediately enabling live catalog matching, cable-stock allocation, AC power verification, and Patch/Pack List rollups.
  - **Stepping Stone to an Optional Standalone PWA:** Because `packages/core/src/stage-plot/` is already pure TypeScript, decoupling Stage Plots from `events` and `item_models` also establishes the exact domain boundary needed if Stage Plot is later extracted into a zero-backend, client-first PWA on `stagebus` (connecting to `StageManifest` via the same `?importUrl` / `&returnUrl` signed handoff contract as `WebSpeakerSim` and `WebMixDesk`).

### Longer-Term / Optional

- **Offline Write Queue:** Client-side `pending_mutations` outbox (`applied_mutations` dedupe, delta bulk counts, offline issue photo uploads) for multi-device offline check-in/out at venues without cell service.
- **Fallback Software Barcode Decoder & QR Labels:** Zero-dep in-house 1D Code128 scanline decoder for browsers without native `BarcodeDetector` support, plus optional QR `/u/<tag>` label sheets.
- **Rich `.gll` / `.clf` / `.frd` Acoustic Parsing:** Shared `@foh/gll` package (synced from `WebSoundTools`) for `.gll` spec auto-fill, `CaseGeometry` silhouettes, and measured export without a pre-exported `.wss-speaker.json`.
- **WebMCP Browser Tools (`navigator.modelContext`):** Expose declarative/imperative WebMCP tools directly from the PWA for in-browser AI assistants (search catalog, inspect event readiness/patch lists, or stage draft edits in the active session).
- **Additional Operational Utilities:** External/sub-rented event lines, full catalog CSV/JSON export, token-scoped iCal feed, app-level off-site R2/restic backup upload, and optional Passkeys/WebAuthn.
