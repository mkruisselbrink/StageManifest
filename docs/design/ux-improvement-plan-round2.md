# StageManifest UX & Workflow Improvement Plan — Round 2

**Status:** Proposed for cross-agent & user review (**no `app/` or `packages/` code modified yet**).  
**Evidence Base:** Visual and behavioral audit of all **56** automated, mutating Retina CUJ screenshots documented in [../cujs/README.md](../cujs/README.md), combined with direct user feedback on onboarding ergonomics (specifically the **Add Model** and **Add Unit** flows).

---

## Executive Summary

Expanding the CUJ verification suite from 33 to **56 screenshots** — and exercising the real `on_site → returned` `409` confirmation gate, `@media print` pack sheet, bulk/container/kit/taxonomy modals, and Crew/Mobile views — surfaced **4 P0 correctness/usability bugs**, **7 P1 workflow redesigns** (led by streamlining the clunky **Add Model** and **Add Unit** onboarding flows and replacing the stacked 2-box combobox), and **5 P2 polish/copy fixes**.

Every finding below references the exact screenshot(s) and source file/line(s) where the issue occurs, along with explicit cross-CUJ guardrails to ensure improvements do not regress any other journey.

---

## P0 — Data Integrity, Return-Mode Correctness & Blocking UI Bugs

### P0-1. Unpacked Serialized Units Incorrectly Flagged as Unreturned & Eligible to Be Marked `Missing`

- **Evidence:** [cuj09-event-return-confirm409.png](../cujs/images/cuj09-event-return-confirm409.png), [cuj09-event-return-active.png](../cujs/images/cuj09-event-return-active.png)
- **Root Cause:**
  - `packages/core/src/availability/state-machine.ts` (lines 114–128): `validateEventTransition(..., 'returned', ...)` loops over all `assignments` checking `if (a.eventId !== event.id || a.returnedAt !== null) continue;` — **without checking `a.packedAt === null`**.
  - When an event transitions `packing → packed` with `confirmIncomplete: true` (leaving `00003`, `00010`, and `00011` unpacked in the warehouse) and later returns from `on_site → returned`, those unpacked units are still reported as _"not returned"_ and — if the admin checks **"Mark unreturned serialized units as Missing"** — `packages/server/src/routes/event-routes.ts` (lines 353–362) executes `UPDATE asset_units SET status = 'missing'` on gear that **never left the warehouse**! (Notice bulk items already do the right thing on line 133: `item.returnedQuantity < item.packedQuantity`.)
  - Companion UI bugs in Return Mode (`cuj09-event-return-active.png`):
    1. `app/src/views/sm-event-pack-tab.ts` (line 373): The per-unit `Return` button only checks `?disabled=${!canReturn}`, leaving `Return` clickable on units with `packedAt === null` (`00003`, `00010`, `00011`).
    2. `app/src/views/sm-event-pack-bulk.ts` (lines 202–231): Bulk return controls have `−1` and `Return All`, but **no `+1` button** (making partial returns like `3/4` awkward) and leave `Return All` enabled even when `packedQuantity === 0`.
    3. `app/src/views/sm-event-pack-tab.ts` (lines 280–283): Header counter always reads `Serialized Units (1/4 packed)` — in Return Mode (`packed` / `on_site`) it omits returned progress (`1/1 returned · 1/4 packed`), and in Packing Mode (`cuj12-crew-pack.png`) it omits unassigned serialized demand (`0/1 packed` even when `Allen & Heath SQ-5 Console` still needs 1 more unit).
- **Proposed Fix:**
  1. In `validateEventTransition` (`packages/core/src/availability/state-machine.ts`), ignore assignments where `a.packedAt === null` when computing `unreturned` items for `targetStatus === 'returned'`, and add regression unit tests in `packages/core/src/availability/availability.test.ts` + server integration tests.
  2. In `sm-event-pack-tab.ts`, disable `Return` when `!canReturn || !a.packedAt`, show a subtle `Not packed` pill on unpacked rows during `on_site`, and display accurate mode-aware header counts (`X/Y packed` including unassigned required quantity during `packing`; `R/P returned` during `packed`/`on_site`).
  3. In `sm-event-pack-bulk.ts`, add a `+1` return button (capped at `packedQuantity`) and disable return buttons when `packedQuantity === 0`.
  4. Update `docs/scripts/cuj-journeys-ops.ts` so CUJ-9 packs two units (e.g. `00001` and `00010`), returns only `00001`, and verifies that the `409` Unreturned modal lists **only** actually packed-but-unreturned items (`00010` + `1× XLR Cable 25 ft`) and never unpacked ones.

### P0-2. Dedicated Print Pack Sheet Defects (`@media print`)

- **Evidence:** [cuj09-event-pack-sheet-print.png](../cujs/images/cuj09-event-pack-sheet-print.png)
- **Root Cause:**
  1. **Status toast prints onto paper:** `packages/ui/src/sm-toast.ts` has no `@media print { :host { display: none !important; } }` rule, so `Packed 00001 ×` renders over the bottom-right footer of the printed pack sheet.
  2. **Contradictory `0 / 0` summary counts for serialized models:** `app/src/views/sm-event-pack-sheet.ts` (lines 206–218) reads `it.packedQuantity / it.returnedQuantity` for _every_ `event_item`, even though serialized progress is tracked on `event_unit_assignments` (`packedAt`/`returnedAt`). As a result, `EV Everse 8 Powered Speaker` prints `QTY 2 | PACKED / RET: 0 / 0` directly below the checked `[☑] 00001 EV Everse 8 Powered Speaker` row.
  3. **Duplicate undifferentiated bulk rows & raw tracking enums:** The bottom summary prints two identical `XLR Cable 25 ft | bulk` lines (`Qty 2` and `Qty 4`) without container provenance (`in RF Rack A`), uses lowercase `serialized` / `bulk` instead of `formatTrackingMode()`, and places `00001 — Everse 8 #1` (child bag) _above_ `Standalone Gear` (which contains `00001` itself). Unassigned serialized models (`Allen & Heath SQ-5 Console`) are not called out in the unit section.
- **Proposed Fix:**
  1. Hide `<sm-toast>` and `<sm-offline-banner>` in `@media print` (or keep offline banner compact if helpful; definitely hide `<sm-toast>`).
  2. In `sm-event-pack-sheet.ts`:
     - Order unit sections deterministically: **Standalone Gear** first, followed by container/rack groups sorted by asset tag, plus an explicit **Unassigned Serialized Gear** callout table when planned serialized qty exceeds assigned units.
     - Compute `packedCount` / `returnedCount` for serialized items from `assignments` (or split the bottom table cleanly into **Bulk & Consumable Items** — with `(in RF Rack A)` source labels — so serialized units are not printed twice with conflicting numbers).
     - Format tracking labels via `formatTrackingMode()`.

### P0-3. Persistent Bottom-Right `<sm-toast>` Blocks Active Controls

- **Evidence:** [cuj09-event-pack-active.png](../cujs/images/cuj09-event-pack-active.png) (toast covers `−1 / +1 / Pack All`), [cuj08-event-overrides-waiver.png](../cujs/images/cuj08-event-overrides-waiver.png) (toast covers `Include` button on `00012`)
- **Root Cause:** `packages/ui/src/sm-toast.ts` (lines 10–25) pins the toast at `right: 1rem; bottom: 1rem` with no auto-dismiss timer (`app/src/sm-app.ts` only clears it on route change or logout). Because right-aligned table/row action buttons also sit near the bottom-right corner, repeated check-offs or exclusions immediately hide the buttons the user wants to click next.
- **Proposed Fix:**
  1. Add auto-dismiss timers in `<sm-toast>` / `<sm-app>` (`4000ms` for `info`/`success`, `8000ms` for `error`, paused while hovered or focused, with manual `✕` button retained).
  2. Reposition to bottom-center (`left: 50%; transform: translateX(-50%); bottom: 1rem`) or top-center below the topbar, with `pointer-events: none` on the host/container and `pointer-events: auto` on the toast pill itself so it never blocks right-column action buttons.

### P0-4. Pack Mode Hides `Needs Repair` / Blocking Issue Warnings on Assigned Units

- **Evidence:** [cuj12-crew-pack.png](../cujs/images/cuj12-crew-pack.png), [cuj12-mobile-pack.png](../cujs/images/cuj12-mobile-pack.png)
- **Root Cause:** `app/src/views/sm-event-pack-tab.ts` (lines 339–356) renders only the asset tag, model/unit name, and `bindingMode` badge (`pinned` / `assigned` / `container child`). Unit `00012 (EW-D Ch 2)` has `status: 'needs_repair'` and an open blocking issue (`Loose BNC antenna jack`), yet Crew in Pack Mode sees zero warning before packing it onto the truck.
- **Proposed Fix:**
  1. Surface a red/amber status badge (`Needs Repair`, `Missing`, `Retired`) and `Blocking Issue` indicator (with tooltip/subtitle of the open blocking issue title) directly on the Pack Mode row whenever `u.status !== 'available'` or an open blocking issue exists for `u.id`.
  2. In `handleScan`, if a scanned unit has an open blocking issue or `status !== 'available'`, still check it off or display a prominent warning toast (`Warning: 00012 is marked Needs Repair — Loose BNC antenna jack`) so crew cannot accidentally miss it during load-out.

---

## P1 — High-Impact Workflow & Ergonomics Redesigns

### P1-1. Overhaul `Add Equipment Model` Onboarding Flow (Addressing "Clunky" Creation)

- **Evidence:** [cuj03-add-model-modal.png](../cujs/images/cuj03-add-model-modal.png), [cuj03-model-readonly.png](../cujs/images/cuj03-model-readonly.png), [cuj05-assets.png](../cujs/images/cuj05-assets.png)
- **Why It Feels Clunky Today (`app/src/views/sm-catalog-modals.ts:133-204`):**
  1. **Missing essential fields:** Cannot set **Manufacturer**, **Is Container / Rack / Case**, or **Notes** at creation time — users must save the model, find it in the Catalog table, open it, click **Edit Model**, set Manufacturer, and save again.
  2. **Broken smart defaults:** Category does not default to the Catalog's active category filter, and changing Category does **not** sync **Tracking Mode** to `category.defaultTrackingMode` (picking `Cables` leaves Tracking Mode stuck on `Serialized`!).
  3. **Dead-end post-save flow:** Submitting dumps the user back onto the Catalog table (where the new model is invisible if Catalog is filtered to another category!) with no way to jump straight into configuring AV specs, interconnects, ports, or adding units.
  4. **Forced two-modal dance for initial inventory:** Onboarding a new microphone or bulk cable requires creating the model in Modal 1, finding it, then opening Modal 2 (`Add Serialized Unit` or navigating to `/bulk` → `Add Stock Pool`) just to record that you own 1 unit or 12 cables.
- **Proposed Redesign:**
  1. Pass `defaultCategoryId` from `<sm-catalog-view>` into `<sm-catalog-modals>`; automatically sync `draftTrackingMode` to `category.defaultTrackingMode` when the user changes Category (until the user manually edits Tracking Mode).
  2. Add **Manufacturer** (`<sm-manufacturer-picker>` or searchable combobox with quick `— None —`), **Container / Rack / Case** checkbox (`isContainer`), and optional **Notes**.
  3. Add an optional **"Initial Inventory"** section inside the modal:
     - When `Tracking Mode === 'serialized'`: `Initial Units to Create` (`0` default; setting `1+` reveals optional `Home Location` and optional `Serial Number` when qty = `1`, auto-assigning sequential tags).
     - When `Tracking Mode === 'bulk' | 'consumable'`: `Initial Stock Qty` (`0` default; setting `> 0` reveals `Location` / `Container` destination so a new cable model is immediately stocked in one submit).
  4. Provide two clear submit buttons in the modal footer:
     - Secondary **`Save & Add Another`** (or **`Save & Stay`**) — stays in Catalog for rapid batch model entry.
     - Primary **`Save & Configure →`** — creates the model (+ optional initial units/stock) and navigates directly to `/models/:id` (automatically opening the **AV Specs & Readiness** tab in edit mode for categories that have a spec schema like Cables, Mixers, Speakers, Microphones, or Wireless Systems, and Overview otherwise).

### P1-2. Overhaul `Add Serialized Unit` Flow

- **Evidence:** [cuj03-add-unit-modal.png](../cujs/images/cuj03-add-unit-modal.png), [cuj03-model-units-tab.png](../cujs/images/cuj03-model-units-tab.png), [cuj05-assets.png](../cujs/images/cuj05-assets.png)
- **Current Gaps (`app/src/views/sm-catalog-modals.ts:206-264`):**
  1. Missing **Custom Name / Label** (`Everse 8 #3`), **Mount Kind** (`Mounted` / `Stored` / `Attached`), **Purchase Cost**, **Purchase Date**, and **Supplier** — forcing an immediate follow-up visit to `/u/:tag` → `Edit Unit` (leaving new units like `00031` with `Unassigned` location and `—` cost in `cuj05-assets.png`).
  2. `Asset Tag` placeholder simply says `Auto` instead of previewing the actual next tag (`Auto (e.g. 00032)` via existing `store.client.getNextAssetTag()`).
  3. `Parent Container` passes _all_ `s.units` (including non-containers) without grouping containers first, uses the clunky 2-box `<sm-unit-picker>`, and leaves `Home Location` ambiguous when a parent container is selected.
  4. Cannot batch-create multiple units of the same model (e.g. buying 4× SM58 mics at once).
  5. `<sm-model-units-tab>` (`cuj03-model-units-tab.png`) has no inline `+ Add Unit` button inside the tab header or empty state (only in the top page hero).
- **Proposed Redesign:**
  1. Add **Custom Name / Label**, **Quantity** (`1` default; when `> 1`, creates N sequential auto-tagged units and hides single-unit Serial Number, optionally appending `#1..#N` to the label prefix), **Mount Kind** (conditionally shown only when Parent Container is selected), and a collapsible **"Purchase & Placement Details"** row (**Supplier**, **Purchase Cost** with placeholder showing model replacement cost, **Purchase Date**).
  2. Fetch `getNextAssetTag()` when opening the modal to show `Auto (next: 00032)` as the Asset Tag placeholder.
  3. Sort containers (`model.isContainer === true`) to the top of the Parent Container picker with clear labels, and show a subtle helper note `"Inherits home location from parent container"` (disabling/dimming `Home Location`) when a Parent Container is chosen.
  4. Add an inline **`+ Add Unit`** button (or **`+ Add Stock Pool`** for bulk/consumable models — see P1-6) directly inside `<sm-model-units-tab>`.

### P1-3. Replace Stacked 2-Box `<sm-combobox>` with a Single-Control Searchable Combobox

- **Evidence:** [cuj03-add-unit-modal.png](../cujs/images/cuj03-add-unit-modal.png), [cuj04-bulk-add-modal.png](../cujs/images/cuj04-bulk-add-modal.png), [cuj04-bulk-transfer-modal.png](../cujs/images/cuj04-bulk-transfer-modal.png), [cuj05-unit-edit.png](../cujs/images/cuj05-unit-edit.png), [cuj07-kit-edit-modal.png](../cujs/images/cuj07-kit-edit-modal.png), [cuj08-event-plan.png](../cujs/images/cuj08-event-plan.png)
- **Root Cause:** `packages/ui/src/sm-combobox.ts` (lines 80–112) renders a separate `<input type="search" placeholder="Filter…">` stacked vertically above a native `<select>` whenever `all.length > 8`. This doubles the vertical height of grid cells (breaking form row alignment in `cuj05-unit-edit.png` and `cuj07-kit-edit-modal.png`), makes forms look cluttered, and forces users to type in one box then click a second box.
- **Proposed Fix (Rule of Two — Single Shared Base Upgrade):**
  - Upgrade `SmComboboxBase` in `packages/ui/src/sm-combobox.ts` to a modern, single-control ARIA 1.2 searchable combobox (`role="combobox"` input + clear `×` button + popover `role="listbox"` dropdown with `ArrowUp`/`ArrowDown`/`Enter`/`Escape` keyboard navigation, highlighting the matching substring, and graceful fallback when `all.length <= 8` or always single-box for uniform height).
  - Because `<sm-model-picker>`, `<sm-unit-picker>`, and `<sm-location-picker>` all inherit from `SmComboboxBase`, every modal and view (Catalog, Unit Edit, Bulk, Kits, Events, Issues) upgrades simultaneously in one clean pass.
  - Also replace the ad-hoc raw `<select>` for `Bulk / Consumable Model` in `app/src/views/sm-bulk-view.ts` with `<sm-model-picker>` for consistency.

### P1-4. Disambiguate Container-Child vs Loose Manual Bulk Rows Across Pack Mode, Offline Mode & `409` Modals

- **Evidence:** [cuj09-event-pack-active.png](../cujs/images/cuj09-event-pack-active.png), [cuj09-event-pack-confirm409.png](../cujs/images/cuj09-event-pack-confirm409.png), [cuj09-event-offline.png](../cujs/images/cuj09-event-offline.png), [cuj09-event-return-active.png](../cujs/images/cuj09-event-return-active.png)
- **Root Cause:** When `RF Rack A` (`00010`) is materialized into an event, its nested `4× XLR Cable 25 ft` becomes a second `event_item` alongside the manually added `2× XLR Cable 25 ft`. Both `sm-event-pack-bulk.ts` (lines 110–129) and `sm-event-pack-tab.ts` (lines 431–440) render only `model.name` + `Bulk`, producing two visually identical `XLR Cable 25 ft` rows with zero indication of which one is inside `RF Rack A` vs loose in `Cable Bin A`.
- **Proposed Fix:**
  1. Persist or resolve the source container/pool label on container-materialized bulk `event_items` (using `source === 'container_child'` + `sourceBulkStockId` → `bulkStock.containerUnitId` → `unit.name` / `assetTag`).
  2. Render a clear provenance pill next to `Bulk` (`In 00010 · RF Rack A` vs `Loose / Manual`) in `<sm-event-pack-bulk>`, `<sm-event-pack-sheet>`, and the `409` confirmation modal list.
  3. On container-materialized bulk items whose `sourceBulkStockId` is already bound to the container's pool, hide the redundant `Select source pool…` dropdown and display the locked source (`From Container: RF Rack A`).

### P1-5. Collapsible Mobile Navigation Drawer & Full-Width Mobile Scan Bar (`<= 820px`)

- **Evidence:** [cuj12-mobile-pack.png](../cujs/images/cuj12-mobile-pack.png)
- **Root Cause:** `app/src/sm-app.css.ts` (lines 103–133) collapses `.sidebar` into a wrapping flexbox at `<= 820px`. With 10 navigation buttons + `Sign out`, the nav wraps into **4 rows (~170 px of chrome)** above every screen, while the topbar puts `<sm-tag-scanner-input>` next to `Jordan Crew crew`, crushing the search input to ~80 px (`"Scan t"`).
- **Proposed Fix:**
  1. Below `820px`, replace the 4-row nav wrap with a compact single-row sticky mobile header (`☰ Menu` toggle button, `StageManifest` title, current user role pill) that opens a clean slide-down / drawer navigation overlay (`<dialog>` or popover with backdrop & Escape dismiss, auto-closing on route click).
  2. Stack the topbar scan input onto its own full-width row (or collapse it into a search toggle when already inside Pack Mode which has its own dedicated barcode scanner input), ensuring `"Scan tag or search catalog…"` is fully legible on `390px` screens.

### P1-6. Streamline Bulk Modals, Container Move Modal, New Event Modal & Model Bulk Tab

- **Evidence:** [cuj04-bulk-add-modal.png](../cujs/images/cuj04-bulk-add-modal.png), [cuj04-bulk-transfer-modal.png](../cujs/images/cuj04-bulk-transfer-modal.png), [cuj06-container-move-modal.png](../cujs/images/cuj06-container-move-modal.png), [cuj08-new-event-modal.png](../cujs/images/cuj08-new-event-modal.png)
- **Proposed Improvements:**
  1. **Bulk Add / Transfer Modals (`app/src/views/sm-bulk-view.ts`):**
     - Replace simultaneous `Location (optional)` + `Or Container Unit (overrides location)` fields with a clear two-option radio/segmented toggle (`Storage Location` | `Inside Container`), showing only the active picker.
     - In **Transfer Bulk Stock**, display the source pool clearly in a subtitle (`From: XLR Cable 25 ft · Cable Bin A (12 available)`), and exclude the source pool from the destination options.
  2. **Model Detail Bulk Stock Tab (`app/src/views/sm-model-units-tab.ts`):**
     - For `bulk` / `consumable` models, add inline `−1` / `+1` quantity buttons and a `+ Add Stock Pool` button directly inside the model's Stock Pools tab so admins can stock a cable without switching to `/bulk`.
  3. **Container Move Modal (`app/src/views/sm-containers-view.ts`):**
     - Show both tag and name in the heading (`Move 00011 · EW-D Ch 1`).
     - Hide `Attachment Kind` when `Parent Container` is set to top-level (empty), and display a `Home Location` selector in that case so un-nesting lets the user set the unit's new shelf/warehouse location immediately.
  4. **Unified Event Create / Edit Modal (`app/src/views/sm-events-view.ts`, `app/src/views/sm-event-edit-modal.ts`):**
     - Extract/reuse `<sm-event-edit-modal>` for **New Event** as well (Rule of Two), keeping Address, Contact Name/Phone, and Crew Notes available in an optional collapsible section (or directly in the 2-column grid) so users don't have to create an event and immediately click **Edit Event** to fill venue address or crew notes.

### P1-7. Inline Container Child Exclusions with Parent Container Context

- **Evidence:** [cuj08-event-plan.png](../cujs/images/cuj08-event-plan.png), [cuj08-event-overrides-waiver.png](../cujs/images/cuj08-event-overrides-waiver.png)
- **Root Cause:** `app/src/views/sm-event-readiness-panel.ts` puts **Container Children & Exclusions** at the very bottom of the right column (pushed below the fold by Readiness & Conflicts) and lists `00011 EW-D Ch 1` / `00012 EW-D Ch 2` without showing which container owns them (`RF Rack A`).
- **Proposed Fix:**
  1. Always show the parent container tag/name alongside each child (`00011 EW-D Ch 1 · in 00010 RF Rack A`) — and show any `Needs Repair` / `Blocking Issue` pill directly on that row so admins immediately see _why_ `00012` should be excluded!
  2. Add an expandable `"Contains 2 units (1 excluded) ▾"` disclosure directly beneath container rows (`Gator 4U Wireless Rack`) in the **Gear List** card on the left so exclusions are discoverable right where the rack is added.

---

## P2 — Visual Polish, Copy Accuracy & Consistency

### P2-1. Fix Taxonomy Typo, Singular/Plural Grammar & Actionable Missing Cost KPI

- **Evidence:** [cuj11-taxonomy-categories.png](../cujs/images/cuj11-taxonomy-categories.png), [cuj11-valuation.png](../cujs/images/cuj11-valuation.png)
- **Root Cause & Fix:**
  - `app/src/views/sm-taxonomy-view.ts` (line 196): `New ${this.tab.slice(0, -1)} name` renders **`New categorie name`** on the Categories tab. Replace with an explicit singular label map (`category`, `manufacturer`, `supplier`, `location`).
  - Fix pluralization in Taxonomy (`1 model` instead of `1 models`) and Valuation (`1 item` instead of `1 items`).
  - Make Valuation's **Missing Cost Audit** KPI card (`app/src/views/sm-valuation-view.ts`) a clickable button/link that navigates straight to `/catalog` with the `Missing cost` quick-filter chip pre-activated.

### P2-2. Humanize Remaining Raw Enums, Timestamps & JSON Literals

- **Evidence:** [cuj05-barcode-jump.png](../cujs/images/cuj05-barcode-jump.png), [cuj05-unit-readonly.png](../cujs/images/cuj05-unit-readonly.png), [cuj08-event-plan.png](../cujs/images/cuj08-event-plan.png), [cuj09-event-offline.png](../cujs/images/cuj09-event-offline.png), [cuj11-taxonomy-categories.png](../cujs/images/cuj11-taxonomy-categories.png), [cuj11-enrichment.png](../cujs/images/cuj11-enrichment.png), [cuj12-crew-dashboard.png](../cujs/images/cuj12-crew-dashboard.png)
- **Locations & Fixes:**
  - `app/src/formatters.ts` + `sm-unit-readonly.ts` / `sm-containers-view.ts`: Humanize spec enum values (`main` → `Main / FOH`, `mic-rx` → `Mic Receiver`, etc. via schema option labels) and mount-kind pills (`attached` → `Attached`, `mounted` → `Mounted`, `stored` → `Stored`).
  - `app/src/views/sm-taxonomy-view.ts`: Render category default tracking mode pills via `formatTrackingMode()` (`Serialized` / `Bulk` / `Consumable` instead of `serialized` / `bulk`).
  - `packages/core/src/availability/` (or `sm-event-readiness-panel.ts`): Format conflict status strings (`Unit 00012 has status "Needs Repair".` instead of `"needs_repair"`).
  - `app/src/views/sm-dashboard-view.ts` (or `packages/server/src/routes/event-routes.ts:398`): Humanize event status transition activity logs (`Civic Center Summer Gala: Planned → Packing`, `On Site → Returned`) using `formatEventStatus()` and non-breaking `→` so arrows never wrap awkwardly (`planned -\n> packing`).
  - `packages/ui/src/sm-offline-banner.ts` (line 42): Format `syncedAt` using localized date/time (`Dec 11, 2026, 11:41 AM`) instead of raw ISO `2026-12-11T19:41:44.543Z`.
  - `app/src/views/sm-enrichment-view.ts`: Render `null` / `undefined` as `—` instead of literal `null`, and unquote plain string values (`"50 Hz – 15 kHz"` → `50 Hz – 15 kHz`; resolve known connector IDs like `"xlr-3m"` → `XLR 3-pin Male (xlr-3m)`).

### P2-3. Eliminate Triple Cancel Buttons on Model Edit Overview

- **Evidence:** [cuj03-model-edit-overview.png](../cujs/images/cuj03-model-edit-overview.png)
- **Root Cause:** `sm-model-detail-view.ts` displays `Cancel Editing` in the page hero, while `sm-model-overview-tab.ts` renders **both** a top-right `Cancel` / `Save Changes` bar AND a bottom-right `Cancel` / `Save Changes` bar — showing 3 Cancel buttons simultaneously on one short form.
- **Proposed Fix:** Keep a single clean `Cancel` / `Save Changes` action bar at the top-right of the edit form card (matching `<sm-unit-edit-form>`), and remove the redundant bottom duplicate bar (or keep the hero button focused purely on `Editing…` indicator / remove duplicate `Cancel` in the form header).

### P2-4. Above-the-Fold Attachments on `Files & Acoustics` & Custom Unit Names on Code128 Labels

- **Evidence:** [cuj03-model-files-acoustics.png](../cujs/images/cuj03-model-files-acoustics.png), [cuj06-labels.png](../cujs/images/cuj06-labels.png)
- **Proposed Fixes:**
  1. On **Files & Acoustics** (`app/src/views/sm-model-detail-view.ts`), place the compact **Manuals & Attachments** upload/list card _above_ (or in a side-by-side layout on wide viewports beside) `<sm-speaker-acoustics-card>` so uploaded PDF manuals (`everse-8-user-manual.pdf`) are immediately visible without scrolling past the tall acoustic plots.
  2. On **Printable Code128 Labels** (`app/src/views/sm-label-sheet-panel.ts`), display the unit's `custom name` (`Everse 8 #1`, `Everse 8 #2`) as a crisp subtitle under the model name so stickers for identical models are distinguishable at a glance.

### P2-5. Empty Default & Merge Feedback on `Apply Kit`

- **Evidence:** [cuj08-event-plan.png](../cujs/images/cuj08-event-plan.png)
- **Proposed Fix:** In `app/src/views/sm-event-detail-view.ts`, default the kit selector to `<option value="">Apply a gear kit…</option>` with `Apply Kit` disabled until a kit is chosen, preventing accidental one-click additions of the first alphabetical kit, and display a clear toast summarizing items added/merged (e.g. `Applied "Small Acoustic PA" (+3 items)`).

---

## Cross-CUJ Guardrails (Regression Prevention Matrix)

| Proposed Change                                | CUJs Protected                     | Explicit Guardrail                                                                                                                                                                                                                    |
| ---------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **P0-1** Return gate ignores unpacked units    | CUJ-9, CUJ-12                      | Keep bulk check `returnedQuantity < packedQuantity` unchanged; verify Crew still gets `403` when closing with genuine unreturned packed items; never mark unpacked units `Missing`.                                                   |
| **P0-2** Print Pack Sheet fixes                | CUJ-9, CUJ-12                      | Preserve Crew RBAC omission of `Est. Replacement Value` in print output; verify `@media print` hides sidebar, topbar, modals, and `<sm-toast>`.                                                                                       |
| **P0-3** Auto-dismissing centered `<sm-toast>` | All CUJs                           | Never steal focus from barcode scanner inputs (`CUJ-5`, `CUJ-9`); keep `role="status"` / `aria-live="polite"` accessible; allow CUJ tests to assert toasts reliably without flaky short timeouts (`>= 4s`).                           |
| **P0-4** Pack Mode issue warnings              | CUJ-9, CUJ-10, CUJ-12              | Warning badges must be visible to both `admin` and `crew` and readable in Dark Mode and `390px` Mobile Pack Mode without wrapping action buttons off-screen.                                                                          |
| **P1-1 / P1-2** Add Model & Add Unit redesign  | CUJ-3, CUJ-4, CUJ-5                | Keep quick keyboard-only entry fast (`Enter` submits); preserve dirty/reset behavior when closing modals; never expose Purchase Cost fields or Add Model/Unit modals to `crew`.                                                       |
| **P1-3** Single-control `<sm-combobox>`        | CUJ-3, CUJ-4, CUJ-5, CUJ-7, CUJ-8  | Must work inside Shadow DOM `<dialog>`/`<sm-modal>` top-layer without clipping (`overflow: hidden` traps!), maintain full keyboard navigation, and expose accessible `combobox`/`listbox` ARIA roles for Playwright & screen readers. |
| **P1-5** Mobile drawer & scan bar              | CUJ-1, CUJ-9, CUJ-12               | Desktop (`> 820px`) 235px sidebar layout must remain 100% unchanged; mobile drawer must keep `Sign out` and `Settings` easily reachable and preserve Crew RBAC nav filtering.                                                         |
| **P2-2** Humanized labels & timestamps         | CUJ-1, CUJ-5, CUJ-8, CUJ-9, CUJ-11 | Keep canonical UTC ISO storage and exact enum values in DB/API untouched — format strictly at the presentation layer.                                                                                                                 |

---

## Suggested Implementation Order (After Review Approval)

1. **Phase 1 (P0 Correctness & Safety):** P0-1 (Return state machine + UI), P0-2 (Print Pack Sheet + `@media print` toast hiding), P0-3 (Auto-dismiss centered toast), P0-4 (Pack Mode `Needs Repair` / blocking issue warnings) + Vitest unit/integration tests.
2. **Phase 2 (P1 Onboarding & Core Components):** P1-3 (Single-control `<sm-combobox>` base class), P1-1 (Add Model redesign + `"Save & Configure →"` + initial inventory), P1-2 (Add Unit redesign + next-tag preview + batch create + Units tab CTA), P1-6 (Bulk/Move/Event modal polish + Model Bulk tab actions).
3. **Phase 3 (P1 Operations & Mobile):** P1-4 (Disambiguated container vs loose bulk rows), P1-5 (Mobile nav drawer + full-width scan bar), P1-7 (Inline container child exclusions).
4. **Phase 4 (P2 Polish & Verification):** P2-1 through P2-5, update CUJ assertions (including CUJ-9 packing two units to verify P0-1 cleanly), regenerate & visually inspect all 56 CUJ screenshots and updated User Guide tutorials/screenshots.
