# StageManifest Critical User Journeys (CUJ-1 – CUJ-12)

Reproducible end-to-end **mutating** verification and visual walkthrough of all 12 Critical User Journeys implemented in StageManifest — covering first-run bootstrap, sign-in, dashboard triage, category-aware catalog browsing (table, applied facet, grid, and top-bar free-text search), redesigned model & serialized unit onboarding (`Save & Configure →`, searchable combobox pickers, live next-tag placeholder), model editing with locked tracking mode, Units tab, live PDF manual + `.wss-speaker.json` acoustics upload (with labeled FR/polar axes & H/V legend), unified cable/snake interconnect editing + post-save verification, bulk & consumable stock pools + segmented location/container modals, top-bar barcode jump, assets power table & blocking issue reporting (`Needs Repair`), containers tree + Move modal + Code128 labels (defaulting to none selected), kits pin preservation (`N1`) + creation + confirmed delete, events list with overlap warnings & `Past & Closed` grouping + live Repair event creation + Duplicate + Apply Kit + Event Plan/Edit/Waiver/inline Container Exclusions, full event pack → print pack sheet → offline venue mode → `409` incomplete pack assertion (`N3`) → on-site → return check-off → `409` unreturned assertion (`P0-1` + `N5` bulk write-off + consumable auto-decrement DB verification) → `Returned`, RF overview, maintenance issues + live Resolve loop, taxonomy categories/hierarchical locations merge/connectors edit, valuation, AI enrichment partial `Approve Selected`, settings + humanized token scopes + Full Admin caution, real `Sign out` → `crew` RBAC + live issue report + server `409` blocking-issue override modal (`N2`), `390×844` mobile Pack Mode / native `<dialog>` nav drawer / mobile Unit Detail, and Dark Mode Dashboard + Pack Mode.

Regenerate and verify all **63** Retina screenshots and programmatic assertions at any time with:

```bash
npm run build:app && npm run docs:cujs
```

> **Note on Non-Visual Automated Coverage:** Offline `401` cache preservation / session-expiration handling is verified directly in `@stagemanifest/state` unit tests (`npx vitest run --project @stagemanifest/state`), and server-side assignment/return/tracking-lock guards (`N2`–`N6`) have dedicated API integration tests in `packages/server/src/event-guards.test.ts`.

- Round 1 UX improvements (implemented & verified): [../design/ux-improvement-plan.md](../design/ux-improvement-plan.md)
- Round 2 UX & workflow improvements (implemented & verified): [../design/ux-improvement-plan-round2.md](../design/ux-improvement-plan-round2.md)

---

## CUJ-1 — First-Run Bootstrap, Sign-In & Dashboard Triage (`/`)

1. Visiting a fresh instance with zero users renders the CLI admin bootstrap instructions (`No users configured yet.`).
2. Once users exist, unauthenticated visits render the Sign-In card.
3. Signing in lands on the **Inventory Dashboard** with 6 KPI cards (`Assets`, `Models`, `Categories`, `Bulk Items` aligned with the sidebar `Bulk & Consumables` badge, `Active Events`, `Open Issues`), a keyboard-accessible sortable **Categories Overview** table with humanized Schema badges, **Metadata & Directory**, **Upcoming Events** formatted in the configured `INSTANCE_TIMEZONE`, and **Recent Activity**.

![CUJ-1a First-Run 0-User Bootstrap Screen](images/cuj01-first-run.png)

![CUJ-1b Sign-In Screen](images/cuj01-login.png)

![CUJ-1c Inventory Dashboard](images/cuj01-dashboard.png)

---

## CUJ-2 — Browsing, Filtering & Comparing Gear in Catalog (`/catalog`)

1. Drilling into **Mixers & Interfaces** hides the redundant `CATEGORY` column, swaps generic `Specs` for `Preamps`, `Inputs` (`16 Mono / 3 Stereo`), `Outputs`, and `USB / Rec`, and surfaces `<sm-spec-filter-bar>` facets.
2. Switching to **Cables** facets directly on `specs.interconnect` (**Signal**, **Connector**, **Length**) with clean `Signal` and `Interconnect` columns and proper singular/plural counts (`1 unit`).
3. Applying a **Length** facet (`30 ft`) filters the Cables table live to `Little Bro 6x2 30ft Snake` and surfaces a `Clear (1)` reset control.
4. Switching to **Grid** mode displays all catalog models as scannable equipment cards with unit/bulk totals and weights, and entering free text (`Everse`) in the top header bar filters the catalog live (`/catalog?q=Everse`).

![CUJ-2a Catalog Filtered to Mixers & Interfaces](images/cuj02-catalog-mixers.png)

![CUJ-2b Catalog Filtered to Cables](images/cuj02-catalog-cables.png)

![CUJ-2c Catalog with Applied Length Facet (30 ft)](images/cuj02-catalog-facet-applied.png)

![CUJ-2d Catalog Grid View](images/cuj02-catalog-grid.png)

---

## CUJ-3 — Onboarding, Inspecting & Documenting a Model (`/models/:id`)

1. Clicking **+ Add Model** opens the redesigned creation modal with a single-control searchable **Manufacturer** combobox, **Category → Tracking Mode** auto-sync, **Container / Rack / Case**, **Notes**, collapsible **Initial Inventory**, and **Save & Configure →** (`Shure Beta 52A Kick Mic` / `BETA52A` navigates directly into `/models/:id?tab=specs&edit=1`).
2. Clicking **+ Add Unit** opens **Add Serialized Unit** with a live next-tag placeholder (`Auto (next: 00031)`), **Quantity** batch creation (`1..50`), **Custom Name / Label** (`Beta 52A #1`), container-first **Parent Container** combobox, and collapsible **Purchase Details** (`B52-9001` created live, updating `Units (1)`, followed by confirmed `Archive / Delete` modal verification).
3. Clicking any model opens a clean **Read-Only Overview** first (Model Summary, single Interconnect card, Readiness & Ports, Manuals & Files) with unified **Edit Model** and modal-backed **+ Add Unit** actions.
4. Clicking **Edit Model** on Overview switches into the editable metadata form with a single **Cancel / Save Changes** action bar, searchable `<sm-manufacturer-picker>`, and locked **Tracking Mode** whenever units, bulk pools, or kits reference the model (`N6`).
5. Opening the **Units** tab lists serialized units (or bulk stock pools with inline `−1`/`+1`) with an inline **+ Add Unit** button right in the card header.
6. Uploading both a PDF manual (`everse-8-user-manual.pdf`) and a `.wss-speaker.json` profile on **Files & Acoustics** renders the attachments manager **above the fold** alongside labeled frequency-response (Hz/dB ticks) and horizontal/vertical polar directivity plots (`<sm-speaker-acoustics-card>`), applying acoustic specs directly to the model via **Apply Specs to Model**.

![CUJ-3a Add Equipment Model Modal](images/cuj03-add-model-modal.png)

![CUJ-3b Add Serialized Unit Modal](images/cuj03-add-unit-modal.png)

![CUJ-3c Model Detail Read-Only Overview](images/cuj03-model-readonly.png)

![CUJ-3d Model Detail Edit Overview Mode](images/cuj03-model-edit-overview.png)

![CUJ-3e Model Detail Units Tab](images/cuj03-model-units-tab.png)

![CUJ-3f Model Files & Acoustics Live PDF + WSS Upload](images/cuj03-model-files-acoustics.png)

---

## CUJ-4 — Defining & Stocking Cables, Snakes & Bulk/Consumable Stock (`/models/:id`, `/bulk`)

1. Clicking **Edit Model** on **AV Specs & Readiness** opens the unified `<sm-interconnect-editor>` (single preferred-unit length input with secondary metric/imperial hint, **Coiled cable** checkbox updating the summary live, domain-grouped Signal Type chips, `Flying` vs `Chassis` ends, and sticky top **Cancel** / **Save Specs & Rules** bar).
2. Saving returns cleanly to the **Read-Only Overview**, confirming the persisted `30 ft coiled` interconnect summary and bottom-center non-blocking toast (`P0-3`).
3. **Bulk & Consumables** (`/bulk`) shows clickable model links, multi-pool model totals (`Model total: 16 across 2 pools`), humanized `Bulk` and `Consumable` (`Black Gaffer Tape 2"`) badges, inline `−1` / `+1`, **+ Add / Set Stock Pool** modal (segmented `Storage Location` | `Inside Container`), and **Transfer Bulk Stock** modal (source summary banner + segmented destination picker).

![CUJ-4a Unified Interconnect Editor](images/cuj04-interconnect-editor.png)

![CUJ-4b Saved Interconnect Persisted on Model Overview](images/cuj04-interconnect-saved.png)

![CUJ-4c Bulk & Consumable Stock Table](images/cuj04-bulk-stock.png)

![CUJ-4d Add / Set Bulk Stock Pool Modal](images/cuj04-bulk-add-modal.png)

![CUJ-4e Transfer Bulk Stock Modal](images/cuj04-bulk-transfer-modal.png)

---

## CUJ-5 — Barcode Jump, Assets Power Table, Unit Detail, Report Issue & Spec Overrides (`/assets`, `/u/:tag`)

1. Entering asset tag `00001` in the persistent top-bar **Scan tag or search catalog…** input jumps directly to `/u/00001` (`EV Everse 8 Powered Speaker · Everse 8 #1`) with its attached tote bag (`00003`, humanized `Attached` badge) and humanized `Main / FOH` role.
2. **All Assets** (`/assets`) supports keyboard-accessible sorting, humanized container mount badges (`Attached`, `Mounted`), **Select All**, batch status updates, and batch **Print Labels**.
3. Clicking **+ Report Issue** on `00002` opens the **Report Unit Issue** modal; submitting a `Blocking` issue (`Crackling HF compression driver`) immediately marks `00002` as `Status: Needs Repair` and displays the open blocking issue card.
4. Viewing `00011` renders the **Read-Only Unit View** separating stored condition (`Status: Available`) from derived placement (`Current Placement (Derived): In Container`), with inline Code128 barcode, humanized `Mic Receiver` & `Mounted` badges, highlighted `UNIT` RF overrides, and collapsible **Activity Timeline**.
5. Clicking **Edit Unit** uses single-control searchable comboboxes for Home Location, Parent Container, and Supplier alongside `Inherit from model` weight and typed **Unit Spec Overrides**.

![CUJ-5a Top-Bar Barcode Jump to Unit 00001](images/cuj05-barcode-jump.png)

![CUJ-5b All Assets Table with Batch Selection](images/cuj05-assets.png)

![CUJ-5c Unit Detail Report Blocking Issue Modal](images/cuj05-unit-report-issue.png)

![CUJ-5d Unit 00002 Marked Needs Repair Post-Issue](images/cuj05-unit-needs-repair.png)

![CUJ-5e Unit Detail Read-Only View (00011)](images/cuj05-unit-readonly.png)

![CUJ-5f Unit Detail Edit Mode (00011)](images/cuj05-unit-edit.png)

---

## CUJ-6 — Organizing Containers, Racks & Configurable Code128 Labels (`/containers`)

1. Hierarchical container tree provides clickable unit links, accurate child counts (`2 children`), humanized `Attached` / `Mounted` badges, expandable nested bulk cable rows (`▾ 4 bulk`), and weight/value rollups.
2. Clicking **Move** on any unit opens the **Move Placement** modal displaying full tag + name (`Move 00011 · EW-D Ch 1`, `00010 — RF Rack A`) and humanized attachment kinds.
3. **Printable Code128 Labels** starts with **zero labels selected** by default when opened directly (preserving pre-selection from Assets batch Print Labels), renders uniform-height cards with custom unit subtitles (`Everse 8 #1`, `FOH SQ-5`, `RF Rack A`), and supports **Standard Grid**, **Avery 5160**, and **Thermal Roll** print layouts.

![CUJ-6a Containers & Racks Tree with Expanded Bulk Contents](images/cuj06-containers.png)

![CUJ-6b Container Move Placement Modal](images/cuj06-container-move-modal.png)

![CUJ-6c Configurable Code128 Label Sheet](images/cuj06-labels.png)

---

## CUJ-7 — Building & Managing Reusable Kits (`/kits`)

1. Displays saved gear templates with clickable model links, pinned-unit badges (`Pin: 00005`), item notes (`FOH`, `Mains`, `Main + mic runs`), **Edit**, and confirmed **Delete** (`<sm-confirm-dialog>`).
2. Clicking **Edit** opens the **Edit Gear Kit** modal preserving and editing `pinnedUnitId` and item notes (`N1` verified across save), alongside live **+ New Kit** creation and confirmed deletion.

![CUJ-7a Reusable Gear Kits List](images/cuj07-kits.png)

![CUJ-7b Edit Gear Kit Modal](images/cuj07-kit-edit-modal.png)

---

## CUJ-8 — Event Planning, Creation, Readiness, Waivers & Container Exclusions (`/events`, `/events/:id`)

1. **Events & Pack Lists** (`/events`) groups events into **Upcoming & Active** and **Past & Closed**, displays full `Start – End` windows, surfaces `Overlaps: Courtyard Jazz Quartet` warning pills on overlapping shows, and provides **Duplicate** and **+ New Event**.
2. Submitting **+ New Event** creates `Repair Bench: EW-D Ch 2` (`Repair` kind) live; applying `Small Acoustic PA` from the empty default `— Apply a gear kit… —` selector merges kit items with pinned `00005` (`N1`), and duplicating + cancelling a copy populates **Past & Closed**.
3. Opening **Civic Center Summer Gala** shows the formatted window, venue, address, client, contact, crew notes, humanized `Manual` source pills, inline `▸ Contains 2 units` container disclosure, **Cable & RF Readiness**, **Availability & Conflicts** (clearly distinguishing `Shortage` from `Overbooked` with `Needs Repair: 00002`), and **Container Children & Exclusions**.
4. Clicking **Edit Event** opens the unified event metadata & crew notes editor.
5. Clicking **Waive (House)** on `Speaker Stand` shows `2 needed · 2 waived (house)` + **Clear Waiver**, and expanding `▾ Contains 2 units` + clicking **Exclude** on broken `00012 (EW-D Ch 2)` (`Needs Repair`, `Blocking Issue`, `In 00010 · RF Rack A`) excludes it cleanly from this event.

![CUJ-8a Events & Pack Lists Directory with Overlap Warnings](images/cuj08-events-list.png)

![CUJ-8b New Event Modal](images/cuj08-new-event-modal.png)

![CUJ-8c Live Repair Event with Applied Gear Kit](images/cuj08-repair-event.png)

![CUJ-8d Event Plan & Readiness](images/cuj08-event-plan.png)

![CUJ-8e Edit Event Modal](images/cuj08-event-edit-modal.png)

![CUJ-8f House Waiver Applied & Container Child Excluded](images/cuj08-event-overrides-waiver.png)

---

## CUJ-9 — Packing, Print Pack Sheet, Offline Mode, `409` Gates & Return Lifecycle (`/events/:id` → `Pack & Return`)

1. While an event is `planned`, **Pack & Return** presents **Start Packing** alongside an expanded **Planned Gear Preview** showing mounted/contained children (`00011`, excluded `00012`, and `Container Bulk` XLRs) and consumables (`Black Gaffer Tape 2"`).
2. Clicking **Start Packing** materializes the pack snapshot: barcode scanning `00001` assigns & packs it (auto-nesting `↳ 00003`), packing `00010` keeps `↳ 00011` nested underneath, and **Bulk & Consumable Items** clearly distinguishes `Loose / Manual` from `In 00010 · RF Rack A` and marks consumables `decremented on close`.
3. Switching to `@media print` renders the clean **Pack Sheet** (`<sm-event-pack-sheet>`) with zero floating toasts, **Standalone Gear** first, sorted container sections, an **Unassigned Serialized Gear** callout, accurate `PACKED / RET` counts, and total weight & replacement value.
4. Clicking **Pin Offline** caches the read-only venue bundle so switching offline displays the **Offline — Read-Only Venue Mode** banner (localized timestamp) with mutations cleanly disabled.
5. Attempting **Mark Packed** with unchecked items triggers the server `409` **Incomplete Pack — Confirm Transition** modal enumerating both unpacked units (`00003`, `00011`: `Not packed`) and unassigned serialized models (`EV Everse 8`: `1 of 2 assigned`, `SQ-5`: `0 of 1 assigned`, `N3`) plus provenance-labeled bulk items.
6. Advancing to **Load Out (On Site)** disables `Return` on never-packed units (`00003`, `00011`) while enabling return check-off on packed units (`00001` returned live; `00010` and `1×` loose XLR left unreturned).
7. Attempting **Mark Returned** triggers the server `409` **Unreturned Items — Confirm Return** modal listing **only** packed-and-unreturned items (`00010` + `1× XLR Cable 25 ft`; never-packed `00003` and `00011` are programmatically verified absent — `P0-1`), offering both **Mark unreturned serialized units as Missing** and **Deduct unreturned bulk items from stock (write off loss)** (`N5`).
8. Confirming transitions the event to `Returned`: DB assertions verify `00010` is `Missing`, unpacked `00011` remains `Available`, consumable `Black Gaffer Tape 2"` auto-decremented `10 → 8`, and written-off `XLR Cable 25 ft` decremented `12 → 11` (sidebar total `26 → 23`).

![CUJ-9a Pack & Return in Planned State with Container Preview](images/cuj09-event-pack-planned.png)

![CUJ-9b Active Packing Mode with Serialized & Bulk Check-Off](images/cuj09-event-pack-active.png)

![CUJ-9c Dedicated Printable Pack Sheet (@media print)](images/cuj09-event-pack-sheet-print.png)

![CUJ-9d Offline Venue Mode](images/cuj09-event-offline.png)

![CUJ-9e 409 Incomplete Pack Confirmation Modal](images/cuj09-event-pack-confirm409.png)

![CUJ-9f On-Site Active Return Check-Off](images/cuj09-event-return-active.png)

![CUJ-9g 409 Unreturned Items Confirmation Modal (P0-1 + N5)](images/cuj09-event-return-confirm409.png)

![CUJ-9h Completed Returned Event State](images/cuj09-event-returned.png)

---

## CUJ-10 — RF Coordination & Maintenance Issues Resolution Loop (`/rf`, `/issues`)

1. **RF Overview** displays friendly family names (`Sennheiser EW-D`), `Unmatched Mic (RX 1 / TX 0)` warnings, standardized `ch` tallies, clickable asset/model/event links, and `Needs Repair` + `Blocking Issue` status badges.
2. **Maintenance & Issues** lists both open blocking issues (`00002` created in CUJ-5 and seeded `00012`) with `Open / Resolved / All` filter pills and an **Affected Upcoming Events** column linking directly to impacted shows (`Courtyard Jazz Quartet`).
3. Clicking **Resolve** on `00002` transitions the issue to `Resolved`, updates the counter pills (`Open (1)` / `Resolved (1)`), and displays the resolved record under the **Resolved** tab.

![CUJ-10a RF & Wireless Overview](images/cuj10-rf.png)

![CUJ-10b Maintenance & Issues (Open Blocking Issues)](images/cuj10-issues.png)

![CUJ-10c Maintenance & Issues Resolved Tab (Post-Resolve)](images/cuj10-issues-resolved.png)

---

## CUJ-11 — Taxonomy CRUD, Insurance Valuation & AI Enrichment Review (`/taxonomy`, `/valuation`, `/enrichment`)

1. **Taxonomy → Categories** displays `New category name`, spec schema bindings, humanized `Serialized` / `Bulk` / `Consumable` default tracking modes, singular/plural model counts (`1 model`), and inline create/edit/delete controls.
2. **Taxonomy → Locations** displays hierarchical parent/child indentation (`↳ Cable Bin A` under `Main Warehouse`) and **Merge & Delete** to safely reassign units and merge bulk pools before deleting an in-use location.
3. **Taxonomy → Connector Types** provides search & family filtering, an inline `warn` compatibility legend, and an **Edit Connector** modal (`trs-6.35-m`) powered by the single-control `<sm-connector-multi-picker>` for both `Mates With` and `Warning Mates With`.
4. **Insurance & Valuation** displays updated post-write-off totals, singularized clickable **Missing Cost Audit →** (`1 item`), category breakdown, CSV export, and print.
5. **AI Enrichment Review Queue** formats null values as `—`, unquotes strings, resolves connector IDs (`XLR 3-pin Male (xlr-3m)`), and updates the action button live to **Approve Selected (1 of 2)** when a subset of fields is checked.

![CUJ-11a Taxonomy Categories](images/cuj11-taxonomy-categories.png)

![CUJ-11b Taxonomy Location Hierarchy & Merge/Delete Modal](images/cuj11-taxonomy-location-merge.png)

![CUJ-11c Taxonomy Connector Types](images/cuj11-taxonomy-connectors.png)

![CUJ-11d Taxonomy Edit Connector Modal (trs-6.35-m)](images/cuj11-taxonomy-connector-edit.png)

![CUJ-11e Insurance & Valuation](images/cuj11-valuation.png)

![CUJ-11f AI Enrichment Review Queue (Partial Selection)](images/cuj11-enrichment.png)

---

## CUJ-12 — Settings, Real Sign-Out → Crew RBAC, Mobile Drawer & Dark Theme (`/settings`, `crew`)

1. **Settings** (Admin) provides **Theme**, **Measurement Units**, **Change Password**, and scoped/expiring **MCP / CLI API Tokens** with humanized scope pills (`Catalog Read`, `Enrichment Propose`, `Events Read`) and an explicit amber warning banner when **Full Admin** is selected.
2. Clicking **Sign out** from `/settings` revokes the server session, clears toasts and offline caches, and resets the route to `/`; signing in as `crew` lands cleanly on the **Crew Dashboard** (hiding `Taxonomy`, `Valuation`, `Enrichment`, and costs; displaying humanized `Planned → Packing` and stock write-off activity) and enforces deep-link route guards (`/valuation` redirects to `/`).
3. **Crew Unit Detail** (`/u/00001`) allows live issue reporting (`Minor scuff on grill corner`, `Info`) and photo upload while hiding `Edit Unit`, `Delete Unit`, and `Purchase Cost`.
4. **Crew Settings** (`/settings`) allows Display Preferences and **Change Password** while hiding admin-only **MCP / CLI API Tokens**.
5. **Crew Event Pack Mode** (`Courtyard Jazz Quartet`) hides admin-only controls (`Edit Event`, `Export WSS`, `Back to Planned`, `Cancel Event`), surfaces `Needs Repair` / `Blocking Issue` and `Open issue: Loose BNC antenna jack` inline on `00012`, and triggers the server-enforced `409` **Unit Has Blocking Issue / Needs Repair** (`Override & Pack`) modal when scanning `00012` (`N2`).
6. **Mobile (`390×844`)** renders a compact sticky topbar with **☰ Menu**, a full-width scanner, a native `<dialog>` slide-over navigation drawer, and responsive **Pack Mode** and **Unit Detail** layouts.
7. **Dark Theme** verifies contrast and legibility across both **Dashboard** and **Pack Mode** (including amber/red status and blocking-issue warnings).

![CUJ-12a Admin Settings, Scoped API Token Mint & Full Admin Warning](images/cuj12-settings.png)

![CUJ-12b Crew Role Dashboard (Post Real Sign-Out)](images/cuj12-crew-dashboard.png)

![CUJ-12c Crew Role Unit Detail with Live Reported Issue](images/cuj12-crew-unit-detail.png)

![CUJ-12d Crew Role Settings (No API Tokens)](images/cuj12-crew-settings.png)

![CUJ-12e Crew Event Pack Mode with Inline Blocking Warning](images/cuj12-crew-pack.png)

![CUJ-12f Crew Pack Mode 409 Blocking Issue Override Modal (N2)](images/cuj12-crew-override-modal.png)

![CUJ-12g Mobile Viewport (390×844) Pack Mode](images/cuj12-mobile-pack.png)

![CUJ-12h Mobile Native Slide-Over Navigation Drawer](images/cuj12-mobile-drawer.png)

![CUJ-12i Mobile Unit Detail (390×844)](images/cuj12-mobile-unit.png)

![CUJ-12j Dark Theme Dashboard](images/cuj12-dark-mode.png)

![CUJ-12k Dark Theme Event Pack Mode](images/cuj12-dark-pack.png)
