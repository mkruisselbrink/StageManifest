# StageManifest UX & Workflow Improvement Plan — Round 2

**Status:** Approved (incorporates all cross-agent review findings `N1`–`N6`, P1/P2 catches, and product decisions).  
**Evidence Base:** Visual and code-verified audit of all **56** automated, mutating Retina CUJ screenshots documented in [../cujs/README.md](../cujs/README.md) plus cross-agent review.

---

## Executive Summary

Expanding the CUJ verification suite from 33 to **56 screenshots** — paired with a line-by-line server/core/UI code audit — uncovered **10 Phase 1 correctness, safety, and data-integrity fixes** (`P0-1`–`P0-4` + `N1`–`N6`), **12 Phase 2–3 workflow, combobox, timezone, and mobile redesigns**, and **13 Phase 4 visual/chart/copy polish items**, plus expanded CUJ & User Guide coverage with programmatic `409` content assertions.

### Confirmed Product Decisions

1. **`N5` (Unreturned Reusable Bulk Stock on Forced Return):** Show an explicit opt-in checkbox in the `409 Unreturned Items` modal — **"Deduct unreturned bulk items from stock (write off loss)"** (`deductUnreturnedBulk?: boolean`) — deducting from `sourceBulkStockId` (or largest pool fallback) and writing an `activity_log` entry when checked, rather than deducting silently.
2. **`"Back to Planned"` in Pack Mode:** Admin-only (`events:plan_write`, matching `Cancel Event`) AND gated behind `<sm-confirm-dialog>` explaining that reverting to `Planned` discards the materialized pack snapshot.
3. **Printable Code128 Labels Default Selection:** Start with **no units selected** when opened directly from **Containers & Labels** (keeping **Select All Visible** / **Select None** buttons), and pre-select the user's chosen rows when launched via **Assets → Batch Print Labels**.

---

## Phase 1 — Correctness, Server Enforcement & Blocking Usability Bugs

### P0-1 + N3 + N5. Event Pack & Return State Machine + Stock Write-Off (`@stagemanifest/core`, `@stagemanifest/server`, `app`)

- **Evidence:** [cuj09-event-return-confirm409.png](../cujs/images/cuj09-event-return-confirm409.png), [cuj09-event-return-active.png](../cujs/images/cuj09-event-return-active.png), [cuj09-event-pack-confirm409.png](../cujs/images/cuj09-event-pack-confirm409.png)
- **Root Causes & Fixes:**
  1. **`P0-1` Unpacked units treated as unreturned / marked `Missing`:** In `packages/core/src/availability/state-machine.ts` (`validateEventTransition(..., 'returned')`), skip serialized assignments where `a.packedAt === null` so never-shipped units are never flagged unreturned or marked `missing` by `packages/server/src/routes/event-routes.ts`.
  2. **`N3` `Mark Packed` ignores unassigned serialized demand:** In `validateEventTransition(..., 'packed')`, iterate serialized `event_items` and add an `IncompleteCheckoffItem` (`kind: 'unit'`, `unitId: undefined`, `expectedQuantity: item.quantity`, `actualQuantity: assignedCount`) whenever `assignedCount < item.quantity`, so unassigned required models (`EV Everse 8 Powered Speaker`, `Allen & Heath SQ-5 Console`) are listed in the `409 Incomplete Pack` dialog.
  3. **`N5` Unreturned reusable bulk stock write-off:** Extend `POST /api/events/:id/transition` with optional `deductUnreturnedBulk?: boolean`. When `targetStatus === 'returned'` and `deductUnreturnedBulk === true`, deduct `Math.max(0, item.packedQuantity - item.returnedQuantity)` from `item.sourceBulkStockId` (or largest pool fallback) for reusable `bulk` items and record an `activity_log` write-off entry. Surface an explicit opt-in checkbox **"Deduct unreturned bulk items from stock (write off loss)"** in the `409 Unreturned Items` modal whenever unreturned bulk items exist.
  4. **Return Mode UI (`sm-event-pack-tab.ts`, `sm-event-pack-bulk.ts`):**
     - Disable per-unit `Return` when `!canReturn || !a.packedAt` and show a `Not packed` pill on unpacked rows during `packed`/`on_site`.
     - Add a `+1` return button (capped at `packedQuantity`) to `<sm-event-pack-bulk>` and disable return buttons when `packedQuantity === 0`.
     - Update the Serialized Units header counter to include unassigned required units during `packing` (`1/6 packed · 2 unassigned`) and show returned progress during `packed`/`on_site` (`1/2 returned`).
     - Gate **"Back to Planned"** behind `isAdmin` AND `<sm-confirm-dialog>` warning that it discards the pack snapshot.

### P0-4 + N2 + N4. Server-Enforced Assignment Guards (Issues, Double-Booking & Stray Scans) (`@stagemanifest/server`, `app`)

- **Evidence:** [cuj12-crew-pack.png](../cujs/images/cuj12-crew-pack.png), [cuj12-mobile-pack.png](../cujs/images/cuj12-mobile-pack.png), `packages/server/src/routes/event-items-routes.ts`, `app/src/views/sm-event-pack-tab.ts`
- **Root Causes & Fixes:**
  1. **`N2` Server enforces retired, blocking-issue/needs-repair, and overlapping-event guards:** In `POST /api/events/:id/assignments` (and `PATCH /api/events/:id/assignments/:assignmentId` when setting `packed: true`):
     - Always reject `retired` units (`409`, `unit_retired`).
     - Check unit status (`needs_repair`, `missing`) and open `blocking` issues (`unit_issues WHERE status = 'open' AND severity = 'blocking'`): reject with `409` (`blocking_issue_override_required`, including issue titles & unit status) unless `overrideBlockingIssue: true` is passed.
     - Check overlapping active events (`planned` / `packing` / `packed` / `on_site` whose window overlaps `[start_at, end_at]`): reject with `409` (`conflict_override_required`, including overlapping event names) unless `overrideConflict: true` is passed.
  2. **`N4` Server & UI prompt before auto-growing / adding stray scanned units:** In `POST /api/events/:id/assignments`, when `eventItemId` is omitted and adding the unit would either create a new `event_item` for an unplanned model or grow `event_items.quantity` beyond planned demand, require `allowAutoGrow: true` (otherwise return `409` `unplanned_unit_scan` with model/quantity details). In `<sm-event-pack-tab>`, intercept `blocking_issue_override_required`, `conflict_override_required`, and `unplanned_unit_scan` `409` responses with a clear confirmation modal (`Cancel` / `Override & Pack` or `Add to Event & Pack`).
  3. **`P0-4` Inline Pack Mode warnings & smart candidate dropdown:**
     - Render `Needs Repair` / `Missing` and `Blocking Issue` warning badges (plus open blocking issue title) directly on assigned unit rows in `<sm-event-pack-tab>` (visible to both `admin` and `crew` in Light, Dark, and Mobile layouts).
     - In the `+ Assign & pack unit…` dropdown, exclude `retired` units and clearly annotate/sort unavailable or overlapping units (putting clean available units first and tagging `(Needs Repair)` / `(Overlapping Event)` so crew never picks a broken or double-booked unit accidentally).

### N1. Preserve Kit Pinned Units & Per-Item Notes (`app/src/views/sm-kits-view.ts`)

- **Evidence:** `app/src/views/sm-kits-view.ts:104`, `packages/server/src/routes/stock-kit-issue-routes.ts:349-362`
- **Fix:** Preserve `pinnedUnitId` and `notes` on `draftItems` in `<sm-kits-view>`, display pinned unit tags (`00005`) and notes on Kit cards, and expose optional pinned unit selection (for serialized models with `qty = 1`) and per-item notes inside the Kit Create/Edit modal.

### N6. Lock Model `Tracking Mode` Once Inventory or History Exists (`packages/server/src/routes/catalog-routes.ts`, `app/src/views/sm-model-overview-tab.ts`)

- **Evidence:** `packages/server/src/routes/catalog-routes.ts:200-212`, [cuj03-model-edit-overview.png](../cujs/images/cuj03-model-edit-overview.png)
- **Fix:**
  - Server `PATCH /api/models/:id`: if `body.trackingMode !== existing.tracking_mode`, check whether any `asset_units`, `bulk_stock`, `kit_items`, or `event_items` reference the model; if so, reject with `409` (`tracking_mode_locked`).
  - UI `sm-model-overview-tab.ts`: disable the Tracking Mode `<select>` with a clear note (`Locked while units, bulk stock, kits, or event history exist`) when in use.

### P0-2. Dedicated Print Pack Sheet Fixes (`app/src/views/sm-event-pack-sheet.ts`, `packages/ui/src/sm-toast.ts`)

- **Evidence:** [cuj09-event-pack-sheet-print.png](../cujs/images/cuj09-event-pack-sheet-print.png)
- **Fixes:**
  1. Add `@media print { :host { display: none !important; } }` to `<sm-toast>` and `<sm-offline-banner>` so toasts never print onto paper.
  2. Order unit groups deterministically: **Standalone Gear** first, then container/rack groups sorted by asset tag, followed by an explicit **Unassigned Serialized Gear** section when planned serialized demand exceeds assigned units.
  3. Fix the summary table: compute actual `packedCount` / `returnedCount` for serialized items from `assignments`, fix the `IN` checkbox to compare `returnedQuantity >= packedQuantity && packedQuantity > 0` (never against planned `quantity`), humanize tracking mode via `formatTrackingMode()`, and label bulk rows with container provenance (`in RF Rack A`).

### P0-3. Auto-Dismissing, Non-Blocking, Accessible `<sm-toast>` (`packages/ui/src/sm-toast.ts`, `app/src/sm-app.ts`)

- **Evidence:** [cuj09-event-pack-active.png](../cujs/images/cuj09-event-pack-active.png), [cuj08-event-overrides-waiver.png](../cujs/images/cuj08-event-overrides-waiver.png)
- **Fixes:**
  1. Auto-dismiss (`4500ms` for `info`/`success`, `8000ms` for `error`, paused on hover/focus, manual `✕` preserved).
  2. Reposition to bottom-center (`left: 50%; transform: translateX(-50%); bottom: 1rem`) with `pointer-events: none` on the wrapper and `pointer-events: auto` on the toast pill so right-column action buttons are never blocked.
  3. Use `role="alert"` + `aria-live="assertive"` for `error` toasts and `role="status"` + `aria-live="polite"` for `info`/`success`, with a monotonic `toastSeq` key so repeating the same message re-announces cleanly and resets the dismiss timer.

---

## Phase 2 — Combobox Unification, Onboarding Redesigns & Instance Timezone

### P1-3. Single-Control Accessible Combobox & Domain Pickers (`packages/ui/src/sm-combobox.ts`, `sm-connector-multi-picker.ts`, `app`)

- **Evidence:** [cuj03-add-unit-modal.png](../cujs/images/cuj03-add-unit-modal.png), [cuj04-bulk-add-modal.png](../cujs/images/cuj04-bulk-add-modal.png), [cuj05-unit-edit.png](../cujs/images/cuj05-unit-edit.png), [cuj07-kit-edit-modal.png](../cujs/images/cuj07-kit-edit-modal.png), [cuj11-taxonomy-connector-edit.png](../cujs/images/cuj11-taxonomy-connector-edit.png)
- **Fixes (Rule of Two):**
  1. Replace the stacked 2-box (`Filter…` + `<select>`) inside `SmComboboxBase` (`packages/ui/src/sm-combobox.ts`) with a single-control ARIA 1.2 searchable combobox (`role="combobox"` text input + clear `×` button + dropdown `role="listbox"` with `ArrowUp`/`ArrowDown`/`Enter`/`Escape` keyboard support and clean positioning inside modals).
  2. Extract first-class **`<sm-manufacturer-picker>`** and **`<sm-supplier-picker>`** subclasses on `SmComboboxBase` and replace duplicate raw `<select>`s across Model Creation, Model Edit, Unit Creation, and Unit Edit.
  3. Upgrade **`<sm-connector-multi-picker>`** (`packages/ui/src/sm-connector-multi-picker.ts`) to use the same single-control searchable combobox pattern so the Edit Connector and Taxonomy Connector forms lose their stacked Filter + Select pair too.
  4. Replace the raw Bulk Model `<select>` in `sm-bulk-view.ts` with `<sm-model-picker>`.

### P1-1. Redesign `Add Equipment Model` Onboarding Flow (`app/src/views/sm-catalog-modals.ts`, `sm-catalog-view.ts`)

- **Evidence:** [cuj03-add-model-modal.png](../cujs/images/cuj03-add-model-modal.png)
- **Fixes:**
  1. Add **Manufacturer** (`<sm-manufacturer-picker>`), **Container / Rack / Case** (`isContainer`), and optional **Notes**.
  2. Default **Category** to the Catalog view's active category filter (`defaultCategoryId`), and automatically sync **Tracking Mode** to `category.defaultTrackingMode` on Category change (until explicitly edited by the user).
  3. Add a compact collapsible **"Initial Inventory (Optional)"** `<details>` section (`Serialized`: count `0+` + Home Location; `Bulk`/`Consumable`: initial qty `0+` + Location/Container) so onboarding a single new item or bulk cable doesn't force a second modal.
  4. Keep **one primary submit action bound to `Enter`** (**`Save & Configure →`**, navigating straight to `/models/:id` and opening AV Specs & Readiness for schema-backed categories like Cables/Mixers/Speakers) plus a secondary **`Save & Stay`** button (`type="button"`) for batch model entry.

### P1-2. Redesign `Add Serialized Unit` Flow (`app/src/views/sm-catalog-modals.ts`, `sm-model-units-tab.ts`)

- **Evidence:** [cuj03-add-unit-modal.png](../cujs/images/cuj03-add-unit-modal.png), [cuj03-model-units-tab.png](../cujs/images/cuj03-model-units-tab.png), [cuj05-assets.png](../cujs/images/cuj05-assets.png)
- **Fixes:**
  1. Fetch `store.client.getNextAssetTag()` on open to show `Auto (next: 00032)` in the Asset Tag placeholder.
  2. Add **Custom Name / Label**, **Quantity** (`1` default; when `> 1`, batch-creates sequential auto-tagged units and hides single-unit Serial Number), conditional **Mount Kind** (shown only when a Parent Container is chosen), and a collapsible **"Purchase Details"** section (**Supplier**, **Purchase Cost** with model replacement cost hint, **Purchase Date**).
  3. Sort containers (`model.isContainer`) to the top of Parent Container options and clearly note/disable `Home Location` (`Inherited from parent container`) while nested.
  4. Add inline **`+ Add Unit`** (for serialized models) and **`+ Add Stock Pool` / `−1` / `+1`** (for bulk/consumable models) directly inside `<sm-model-units-tab>`.

### P1-6. Streamline Bulk Modals, Container Move Modal & Unified Event Create/Edit Modal

- **Evidence:** [cuj04-bulk-add-modal.png](../cujs/images/cuj04-bulk-add-modal.png), [cuj04-bulk-transfer-modal.png](../cujs/images/cuj04-bulk-transfer-modal.png), [cuj06-container-move-modal.png](../cujs/images/cuj06-container-move-modal.png), [cuj08-new-event-modal.png](../cujs/images/cuj08-new-event-modal.png)
- **Fixes:**
  1. **Bulk Add & Transfer Modals (`sm-bulk-view.ts`):** Replace simultaneous `Location` + `Or Container` fields with an explicit radio/segmented toggle (`Storage Location` | `Inside Container`), display a source summary banner in **Transfer Bulk Stock** (`Transferring XLR Cable 25 ft from Cable Bin A · 12 available`), and exclude the source pool from destinations.
  2. **Container Move Modal (`sm-containers-view.ts`):** Display full tag + name (`Move 00011 · EW-D Ch 1`), hide `Attachment Kind` when moving to top-level, and show a `Home Location` picker when un-nesting to top-level.
  3. **Unified Event Create / Edit Modal (`sm-event-edit-modal.ts`, `sm-events-view.ts`):** Reuse `<sm-event-edit-modal>` for **New Event** as well (Rule of Two), keeping Address, Contact Name/Phone, and Crew Notes available during initial creation.

### P1-TZ. Unified `formatDateTime()` Respecting `INSTANCE_TIMEZONE` (`@stagemanifest/server`, `@stagemanifest/state`, `app`)

- **Fixes:**
  1. Expose `instanceTimezone` from `packages/server/src/config.ts` on `/api/auth/me` (or `/api/bootstrap`) and store it on `AppStateSnapshot`.
  2. Add shared `formatDateTime(iso, tz)`, `formatDateRange(start, end, tz)`, and `formatShortDate(iso, tz)` helpers in `app/src/formatters.ts` and replace all 6 ad-hoc `toLocaleString()` calls (Events list, Event detail, Pack sheet, Dashboard activity, Issues affected events, Offline banner) so touring crew never sees load-in times shift across device time zones.

---

## Phase 3 — Pack Mode Disambiguation, Mobile Drawer, Inline Exclusions & Events Overlaps

### P1-4. Disambiguate Container-Child vs Loose Bulk Rows & Nest Container Children in Pack Mode

- **Evidence:** [cuj09-event-pack-active.png](../cujs/images/cuj09-event-pack-active.png), [cuj09-event-pack-confirm409.png](../cujs/images/cuj09-event-pack-confirm409.png), [cuj09-event-offline.png](../cujs/images/cuj09-event-offline.png)
- **Fixes:**
  1. Label container-materialized bulk items with a provenance badge (`In 00010 · RF Rack A`) vs `Loose / Manual` across Pack Mode, Offline Mode, Print Pack Sheet, and `409` modals; hide the redundant `Select source pool…` dropdown on container-materialized bulk rows.
  2. Hide `Returned: 0/1` on bulk rows during `packing` status (display returned counts only in `packed`/`on_site`/`returned`).
  3. Visually nest mounted/attached container children (`00003` under `00001`, `00011` under `00010`) in Pack Mode (`sm-event-pack-tab.ts`) and expand pinned container contents in the `planned` status **Planned Gear Preview** (`cuj09-event-pack-planned.png`).

### P1-5. Collapsible Mobile Navigation Drawer & Full-Width Mobile Scan Bar (`<= 820px`)

- **Evidence:** [cuj12-mobile-pack.png](../cujs/images/cuj12-mobile-pack.png)
- **Fixes:**
  1. Below `820px`, replace the 4-row wrapped nav bar with a compact sticky mobile topbar (`☰ Menu`, `StageManifest`, role pill) opening a slide-over nav drawer (auto-closes on route select & `Escape`).
  2. Give `<sm-tag-scanner-input>` a dedicated full-width bar on mobile so `"Scan tag or search catalog…"` never truncates to `"Scan t"`, and keep Pack/Return buttons aligned cleanly on mobile item rows.

### P1-7. Inline Container Child Exclusions, Clearer Conflict/Readiness Copy & Events List Overlaps

- **Evidence:** [cuj08-event-plan.png](../cujs/images/cuj08-event-plan.png), [cuj08-event-overrides-waiver.png](../cujs/images/cuj08-event-overrides-waiver.png), [cuj08-events-list.png](../cujs/images/cuj08-events-list.png)
- **Fixes:**
  1. Show parent container context (`in 00010 RF Rack A`) and `Needs Repair` / `Blocking Issue` pills on every Container Child Exclusion row, plus an expandable inline child list directly beneath container rows in the **Gear List**.
  2. **Conflict copy (`packages/core/src/availability/conflicts.ts`):** When a model shortage has zero overlapping events and is caused by unavailable/broken units, report `"1 of 2 units unavailable (Needs Repair: 00002)"` with badge `Shortage / Unavailable` instead of blaming `Overbooked`.
  3. **Readiness copy (`sm-event-readiness-panel.ts`):** Render `"2 needed · 2 waived (house)"` instead of `"Covered 0 / 0 · Waived 2 (house)"`.
  4. **Events List (`sm-events-view.ts`):** Compute overlapping active events client-side and render an `Overlaps with …` warning pill on overlapping event cards, display full `Start – End` windows via `formatDateRange()`, and group into **Upcoming / Active** and **Past / Closed** sections.

---

## Phase 4 — Visual Polish, Charts & Expanded CUJ Regression Gate

### P2 Polish Items

- **P2-1:** Fix `New categorie name` → `New category name` (`sm-taxonomy-view.ts:196`); fix pluralization (`1 model`, `1 item`); make Valuation's **Missing Cost Audit** card clickable to `/catalog?missingCost=1`.
- **P2-2:** Humanize remaining raw strings: `manual` → `Manual` on Event Gear List, `main` / `mic-rx` / `attached` / `mounted` / `stored`, `serialized` / `bulk` pills in Taxonomy, `"needs_repair"` → `"Needs Repair"` in conflicts, `Planned → Packing` non-breaking arrows in activity log, localized timestamp in Offline banner, and `—` / unquoted values in Enrichment.
- **P2-3:** Eliminate triple Cancel buttons on Model Edit Overview (`sm-model-overview-tab.ts`), keeping one clean form action bar. Also fix the empty grey footer band in `409` modals by putting modal action buttons inside `slot="footer"`, and replace clunky `"Unit (0/1)"` with `"Not packed"` / `"Not returned"` (and `"1 of 2 assigned"` for unassigned models).
- **P2-4:** Move **Manuals & Attachments** above (or beside) `<sm-speaker-acoustics-card>` on **Files & Acoustics**; add axis ticks & Hz/dB labels to the FR chart, add a clear **H (Horizontal)** / **V (Vertical)** legend to the polar plot, and humanize `point-source` / `quadrant` badges.
- **P2-5:** On **Code128 Labels**, start with **none selected** by default (preserving pre-selection when navigated from Assets batch Print Labels), print custom unit names (`Everse 8 #1`) beneath model names, and use uniform fixed card heights.
- **P2-6:** Default **Apply Kit** to empty `— Apply a gear kit… —` with merge toast feedback; use human scope labels on API Token pills + add a clear caution note beside **Full Admin**; add `<datalist>` family suggestions in Connector Edit; display Location hierarchy (`↳ Cable Bin A` indented under `Main Warehouse`); distinguish **Approve Selected (1/2)** when partial fields are checked in Enrichment.

### Phase 4 CUJ Expansion & Programmatic Regression Gate

- Fix [docs/cujs/README.md](../cujs/README.md) inaccuracies (`Rental` removed from `EventKind`; accurate Enrichment `Approve Selected` screenshot).
- Add programmatic `expect` assertions in `cuj-journeys-ops.ts` verifying the **exact contents** of both `409` dialogs (ensuring unpacked units never appear in the Return `409` dialog and unassigned models DO appear in the Pack `409` dialog) plus post-Confirm unit status (`Available` vs `Missing`) and bulk write-off deduction.
- Add the missing CUJ flows & screenshots:
  1. **Loan / Repair event creation** (actually creating `Repair Bench: EW-D Ch 2` and verifying it on the Events list).
  2. **Consumables** (seed Gaffer Tape, pack 2 rolls, return event, verify stock auto-decrements).
  3. **Duplicate Event** and **WSS Export/Import**.
  4. **New Kit creation** + **Apply Kit with pinned unit** (regression-testing `N1`) + Kit Edit preserving pins.
  5. **Destructive confirmation dialogs** (Model Archive/Delete, Unit Delete, Kit Delete).
  6. **Conflict resolution** & **Top-bar free-text catalog search**.
  7. **Intra-step screenshots:** uploaded PDF manual visible above fold (`CUJ-3`), `00002` showing `Needs Repair` post-issue (`CUJ-5`), final `Returned` state (`CUJ-9`), partial-field `Approve Selected` (`CUJ-11`), Crew scanning a `Needs Repair` unit & Crew reporting an issue (`CUJ-12`), plus **Dark Mode** Pack Mode / warning badges / modal and **Mobile** Unit Detail!
- Update [docs/user-guide.md](../user-guide.md) and its screenshots to match the redesigned flows, and visually inspect every newly added or changed PNG before committing.

---

## Execution Phases

```mermaid
flowchart LR
  P1["Phase 1: P0-1 + N3 + N5 · P0-4 + N2 + N4 · N1 · N6 · P0-2 · P0-3"]
  P2["Phase 2: P1-3 combobox & pickers · P1-1 / P1-2 onboarding · P1-6 modals · Instance TZ"]
  P3["Phase 3: P1-4 bulk/nesting · P1-5 mobile drawer · P1-7 exclusions, conflicts & overlaps"]
  P4["Phase 4: P2 polish & charts · Expanded CUJs, 409 assertions & User Guide"]
  P1 --> P2 --> P3 --> P4
```
