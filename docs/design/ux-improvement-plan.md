# StageManifest UX Audit & Improvement Plan (Revised — Implemented & Verified)

Prioritized, cross-CUJ-verified improvement plan incorporating our initial walkthrough of [../cujs/README.md](../cujs/README.md) **and** every verified finding from the independent CUJ UX verification audit.

> **Status:** All P0, P1, and P2 fixes below have been implemented, unit/integration/E2E tested, and re-verified across the expanded 33-screenshot mutating CUJ suite (`npm run docs:cujs`). See [../cujs/README.md](../cujs/README.md) for visual verification evidence.

---

## P0 — Data Integrity, Silent Data Loss & Broken Core Flows

### P0-1. Enforce Event Transition Confirmation Gates (Stop Bypassing `409`)

- **Problem:** `SmEventPackTab.handleTransition` hardcodes `confirmIncomplete: true` (`app/src/views/sm-event-pack-tab.ts#L65-L68`). Clicking `→ returned` or `→ packed` silently bypasses the server's `409` incomplete/unreturned check, closing events with missing gear without asking.
- **Fix:** Send `confirmIncomplete: false` first; on `409` with `incompleteItems`, open an `<sm-confirm-dialog>` listing the unpacked/unreturned items and only re-submit with `confirmIncomplete: true` upon explicit user confirmation (plus allow marking missing units or confirming consumable decrement cleanly).
- **Cross-CUJ Guard:** Fast-path transitions where all units & bulk items are already checked off remain single-click.

### P0-2. Support Bulk & Consumable Packing / Returning in Pack Mode

- **Problem:** `SmEventPackTab` only renders serialized `assignments`; bulk & consumable `event_items` (`packedQuantity`, `returnedQuantity`, `sourceBulkStockId` pool picker) cannot be packed or returned at all.
- **Fix:** Add a **Bulk & Consumable Items** section to `SmEventPackTab` with `-` / `+` / **Pack All** / **Return All** controls wired to `updateEventItem`, plus a source stock-pool selector when a bulk model exists in multiple locations/containers.
- **Cross-CUJ Guard:** Keep serialized barcode check-off prominent at the top and group items cleanly by container/rack.

### P0-3. Fix Silent Data Loss on `"Done Editing"` & Unify Edit Mode Bar

- **Problem:** Clicking `"Done Editing"` on `/models/:id` and `/u/:tag` silently discards unsaved form edits while the real **Save** button sits below the fold; Model Detail also has two overlapping edit controls (header **Edit Model** + tab **Edit Specs**).
- **Fix:** Replace `"Done Editing"` with an unambiguous **Cancel** / **Save Changes** bar (sticky or top-right header) backed by a dirty-state guard (`<sm-confirm-dialog>` if leaving with unsaved changes), and use one single edit-mode toggle per detail page.
- **Cross-CUJ Guard:** Read-only view remains the clean default on both `/models/:id` and `/u/:tag`.

### P0-4. Make Events Editable & Display Event Dates / Details in Event Header

- **Problem:** `updateEvent` is unused in the UI — after creating an event, its dates, venue, client, contact, address, and crew notes can never be viewed in full or edited, and the Event Detail header omits the event date/time window.
- **Fix:** Display the formatted date/time window, venue, client, and contact summary in the Event Detail header, and add an **Edit Event** modal (`admin` only) wired to `updateEvent`.
- **Cross-CUJ Guard:** Crew users see full read-only venue/contact/crew-notes details without edit controls.

### P0-5. Remove Legacy Flat Cable Specs Completely + Move Catalog Cable Facets onto `interconnect` (Atomic Change)

- **Problem:** Flat legacy fields (`cableType`, `connectors`, `lengthFt`, `lengthM`, `channels`) still exist on `ModelSpecs` and `CATEGORY_SPEC_SCHEMAS.cable`, causing duplicate fields on both Read-Only Overview (`AV Specifications → Length (ft) 30`) and Edit Mode (`AV Specs & Readiness`), while Catalog's `Length (ft)` facet/chips/column still read legacy `specs.lengthFt`.
- **Fix (shipped together so facets never regress):**
  1. Remove `cableType`, `connectors`, `lengthFt`, `lengthM`, and `channels` from `ModelSpecs` and `CATEGORY_SPEC_SCHEMAS.cable`.
  2. Add SQLite migration `0004_migrate_legacy_cable_specs` migrating any existing legacy cable fields into `specs.interconnect` and stripping the flat keys; update `@stagemanifest/snipeit-import` and `capture-cujs.ts` to write `specs.interconnect` directly.
  3. Update `<sm-spec-filter-bar>`, `catalog-columns.ts`, and `sm-catalog-view.ts` to read & facet **Signal Type**, **Connector**, and **Length** directly from `specs.interconnect`.
  4. Remove the redundant `AV Specifications (Cables)` card on Overview & Specs tabs so **Interconnect** is the sole source of truth for cables/snakes/boxes.

---

## P1 — High-Friction UX, Role Gating & Operational Completeness

### P1-1. Sign-Out Error Surfacing, Route Reset & `crew` Route Guard (CUJ-12)

- **Fix:** Surface errors from `POST /api/auth/logout` (instead of silently swallowing failures and leaving a live cookie), reset route to `/` on successful logout, and guard `/valuation`, `/enrichment`, and `/taxonomy` in `sm-app.ts` `renderView()` so `crew` deep-links redirect cleanly to `/`. Also fix `capture-cujs.ts` `PUBLIC_ORIGIN` so real sign-out → sign-in is exercised end-to-end.
- **Cross-CUJ Guard:** Preserve deep-link URLs on normal browser reloads for authenticated users.

### P1-2. Role-Gate All Admin-Only Actions & Humanize Pack Mode Transitions (CUJ-9, CUJ-12)

- **Fix:**
  - Hide admin-only buttons from `crew` (`Cancel Event`, `Export WSS`, `Delete`, etc.) so crew never hit `403` toasts.
  - Replace raw `→ packing` / `→ cancelled` labels with human actions (**Start Packing**, **Mark Packed**, **Load Out (On Site)**, **Mark Returned**, **Cancel Event**).
  - While an event is `planned`, show a concise explanation callout (_"Start Packing locks in a snapshot of planned gear and expands containers for barcode check-off"_) plus a read-only preview of planned items.

### P1-3. Dedicated Printable Pack Sheet & Configurable Code128 Label Sheet (CUJ-6, CUJ-9)

- **Fix:**
  - **Print Pack Sheet:** Render a dedicated `@media print` pack-sheet layout with venue/date/client/contact header, case/rack grouping, serialized & bulk checkboxes, cable summary, and optional admin value subtotal (instead of printing whatever tab is open).
  - **Code128 Label Sheet:** Remove the hard 60-unit cap, exclude `retired` units by default, add unit selection (plus a **"Print Labels"** batch action from `/assets`), and add Avery-sheet / thermal-roll `@page` layout settings.

### P1-4. Unify `+ Add Unit` Behavior & Add Report Issue / Activity to Unit Page (CUJ-3, CUJ-5, CUJ-10)

- **Fix:**
  - Make **+ Add Unit** on Model Detail open the same **Add Unit** modal (pre-filled with that model) instead of silently allocating & burning an asset tag on a single click.
  - Add a **+ Report Issue** button directly inside the Unit Detail `Unit Issues` card (available to both `admin` and `crew`) and add a collapsible per-unit **Activity Timeline** card.

### P1-5. Event Plan & Readiness Actionability + Container Overrides & WSS Import (CUJ-8)

- **Fix:**
  - In **Cable & RF Readiness**, show _which_ gear created each requirement (`Speaker Stand ×2 ← EV Everse 8 ×2`), plus inline **Waive (House)** toggle and **+ Add Suggested** (showing any `introducesRequirements` hint).
  - Fix `Apply Kit` button wrapping (`white-space: nowrap`), don't pre-select a model in the Gear List picker without user selection, add inline quantity edit (`-`/`+`) and accessible confirmed remove buttons (`aria-label`), replace raw `error` badge with `Overbooked` + clickable link to the overlapping event.
  - Add UI for **Container Child Overrides** (`exclude`/`swap` inside packed racks) _(historical note: Event `.wss-project.json` Import/Export was later retired in favor of the embedded **Acoustic Sim** tab `<sm-event-embedded-doc-host>`, while `wss_project` remains supported for Snipe-IT imports and historical `wss_import` rows)_.

### P1-6. Settings Completeness: Change Password + Scoped/Expiring API Tokens (CUJ-12)

- **Fix:** Add **Change Password** form (`POST /api/auth/password`, both roles), plus scope checkboxes, expiry selector, error handling, **Copy** button, token metadata (scopes, expiry, last-used), accessible labels, and `<sm-confirm-dialog>` on **Revoke** for admin API tokens. Also expand unit system selector to cover both **weight** (`lb`/`kg`) and **length** (`ft`/`m`).

### P1-7. Full CRUD, Search/Filter & Delete Confirmations Across Taxonomy, Kits, RF, Issues, Bulk & Containers (CUJ-4, CUJ-6, CUJ-7, CUJ-10, CUJ-11)

- **Taxonomy (`/taxonomy`):** Add inline/modal **Edit** for Manufacturers, Suppliers, Locations (and location delete with bulk-merge picker), add search/family filter on Signal/Connector Types, replace free-text `Mates With` with a shared multi-select connector picker, explain `warn:` mating badges, and guard **every** tab's Delete button with `<sm-confirm-dialog>`.
- **Enrichment (`/enrichment`):** Add per-field checkboxes wired to `approvedFields` with friendly field labels while keeping `Approve All` as 1-click default.
- **Kits (`/kits`):** Add **Edit Kit** modal, confirm before Delete, and link model names to `/models/:id`.
- **Containers (`/containers`):** Make container & child rows clickable to `/u/:tag`, fix misleading rollup count (show e.g. `2 children` instead of `3 units` counting the rack itself), allow expanding `bulk` contents inside containers, hide redundant `1 unit` pill on leaf rows, and allow moving units/bulk directly.
- **RF Overview (`/rf`):** Show friendly system family label (not raw slug `sennheiser-ew-d`), link tags to `/u/:tag`, standardize `ch` labels, flag unmatched RX/TX bands (`RX 1 / TX 0`), and surface `needs_repair` / blocking-issue badges.
- **Issues (`/issues`):** Link unit tags to `/u/:tag`, display unit/model names, add `Open / Resolved / All` filter, and show **affected upcoming events**.
- **Bulk (`/bulk`):** Link model names to `/models/:id`, group/show total quantity per model, and humanize tracking badge (`Bulk` / `Consumable`).
- **Global Search Bar:** Shorten/clarify placeholder, rename button dynamically or to **Go / Search**, and support `/hardware/:snipeitId` legacy QR redirects in `handleGlobalScan`.

---

## P2 — Visual Polish, Layout & Accessibility

- **Fix `.shell` bottom band (`sm-app.ts`):** Move `<sm-toast>` outside `.shell` so the 2-column CSS grid doesn't create a second implicit row eating the bottom ~12% of the viewport!
- **Humanize all status & schema badges:** Map `in_container`, `at_location`, `needs_repair`, `on_site`, `mixer_interface` to human labels (`In Container`, `At Location`, `Needs Repair`, `On Site`, `Mixer / Interface`), and visually separate stored operational status (`Available` / `Needs Repair`) from derived location state (`In Container`).
- **Complete Unit Spec Overrides (`sm-unit-edit-form.ts`):** Remove `.slice(0, 6)` cap and render proper `<select>` / checkbox inputs for enum & boolean schema fields.
- **Catalog & Dashboard polish:** Hide redundant `CATEGORY` column when filtered to 1 category, drop redundant `Length` column on Cables (already inside Interconnect summary), clarify `Inputs (M/S)` (`16 Mono / 3 Stereo`), fix `1 units` → `1 unit`, show dates on Dashboard **Upcoming Events**, align sidebar `Bulk & Consumables` count with total bulk items, and label Valuation's bulk replacement fallback clearly.
- **Interconnect Editor ergonomics:** Single length input respecting the user's `ft`/`m` preference (with live secondary unit hint) instead of two competing inputs, and group Signal Type chips by domain (`Audio Analog`, `Audio Digital`, `Network & Control`, `Power`, `RF`, `Video & Data`).
- **Form & A11y polish:** Replace misleading `0.00` placeholder on Weight Override with `Inherit from model`, humanize upload kind options (`Photo`, `Manual (PDF)`, `Datasheet (PDF)`, `Receipt`, `WebSpeakerSim`), add **Select All** checkbox on `/assets`, make sortable `<th>` headers keyboard-accessible (`<button>` + `aria-sort`), and convert the clickable `<div class="brand">` to a `<button>` / `<a>`.

---

## Expanded CUJ Verification Suite (`docs/scripts/capture-cujs.ts`)

After implementing the fixes above, expand `docs/scripts/capture-cujs.ts` and [../cujs/README.md](../cujs/README.md) to genuinely exercise and capture every mutating and operational workflow (not just read-only views):

1. **Onboarding New Gear:** Add Model modal → Add Unit modal (atomic tag) → Printable Code128 Label Sheet.
2. **Event Creation & Full Show Lifecycle:** New Event modal → Edit Event → Apply Kit → Readiness Waive & Quick-Add → `planned → packing` (snapshot) → Pack serialized (barcode scan) + Pack bulk → Incomplete confirmation gate (`409` dialog) → `packed → on_site → returned` → Print Pack Sheet.
3. **Offline Venue Mode:** Pin Offline → offline banner → read-only pack list & cached manuals.
4. **Field Issue & Repair Loop:** Unit Detail → Report Issue modal → `needs_repair` status → Issues view showing affected upcoming event → Resolve.
5. **Models, Specs, Interconnect & Attachments:** Edit Model → Interconnect Editor (post-save) → Upload Manual PDF / `.wss-speaker.json` acoustics card → Bulk Stock Add/Set & Transfer modals.
6. **Crew Role & Real Sign-Out → Sign-In:** Real `Sign out` from `/settings` (verifying route reset to `/` & session revocation) → Sign in as `crew` → verify Crew Dashboard, Unit Detail (Report Issue & Photo allowed, Edit/Costs hidden), Event Pack Mode (`Cancel Event` and edit actions hidden), and Settings (Change Password allowed, Tokens hidden).
7. **Responsive & Dark Mode:** Mobile viewport (`390×844`) Pack Mode + Dark theme screenshot + zero-user First Run login screen.
