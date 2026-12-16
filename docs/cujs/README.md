# StageManifest Critical User Journeys (CUJ-1 – CUJ-14)

Reproducible end-to-end **mutating** verification and visual walkthrough of all 14 Critical User Journeys implemented in StageManifest — covering first-run bootstrap (wrapped CLI + Copy command + disabled form), sign-in, dashboard triage, category-aware catalog browsing (table, applied facet, grid, and top-bar free-text search), model & serialized unit onboarding (`Save & Configure →`, searchable combobox pickers, default root Home Location, live next-tag placeholder), model editing with locked tracking mode, Units tab, live PDF manual + `.wss-speaker.json` acoustics upload (applying canonical `coverage`/`frequencyRange`), unified cable/snake interconnect editing + post-save verification, Bulk & Consumable Add (`+`)/Set (`=`)/inline/Transfer mutations, top-bar barcode jump + live photo upload, Assets batch → Print Labels handoff & blocking issue reporting (`Needs Repair`), Containers tree + Move + Code128 & Avery 5160 print labels, Kits pin preservation + creation + confirmed delete, Events list with overlap warnings & `Past & Closed` grouping + Repair event creation + searchable Apply Kit + `Back to Planned` confirm + Duplicate + confirmed `Cancel Event` + closed-event notes-only immutability + WSS Export/Import round-trip + Event Plan notes/Waiver/unified inline Container Exclusions, full event pack → unplanned scan override → full-page 3-section `@media print` Pack Sheet → Offline Venue Mode → `409` incomplete pack assertion → On-Site → Return check-off → `409` unreturned assertion (only packed-and-unreturned items + opt-in bulk write-off + consumable auto-decrement DB verification) → `Returned`, RF overview, Maintenance Issues (`Open` default + **Resolve Issue** modal with resolution notes & unit recovery + `Reopen`), Taxonomy Categories / Hierarchical Location Merge with child reparenting / Connectors Edit, Valuation with inline **Missing Cost Audit**, AI Enrichment partial `Approve Selected` live submission, Settings Metric persistence + Token Mint/Full Admin caution/Revoke, `Sign out` → `crew` RBAC (hiding costs, `Order #`, `Purchase Date`, and `receipt` attachments) + Crew Change Password + issue report + server `409` blocking-issue override modal, `390×844` mobile 1-row sticky topbar / expandable scanner / native `<dialog>` nav drawer / mobile Unit Detail, WCAG AA Dark Mode Dashboard + Pack Mode, **CUJ-13 Event Patch Lists** (multi-hop named mixers/stageboxes/subsnakes, stereo pair + structured shared stands, live hardware/cable validation & row details modal, Festival Base + Clone Act + Changeover Matrix, cross-act peak Rollup & Pack List Sync + Two-Tier Cable Readiness handoff, `@media print` Patch Sheet, `on_site` admin soundcheck editing, `crew` offline read-only access, and mobile dark mode), and **CUJ-14 Interactive 2D Stage Plot, AC Power Budgeting & Advancing Packet** (Festival Base inheritance, 3D verticality cable lengths, Venue Power Drop inspector, live 80%/100% circuit load checks, Advancing Packet print modal + `@media print`, `390×844` mobile layout, and Dark Mode).

Regenerate and verify all **85** Retina screenshots and programmatic assertions locally at any time (`docs/cujs/images/` is gitignored to keep the repository lightweight):

```bash
npm run build:app && npm run docs:cujs
```

> **Note on Non-Visual Automated Coverage:** Offline `401` cache preservation, cold-offline launch hydration, and offline pinned patch-sheet hydration are verified directly in `@stagemanifest/state` unit tests (`npx vitest run --project @stagemanifest/state`); multi-hop routing, rollup peak math, changeover diffing, and hardware validation invariants are verified in `packages/core/src/patch/patch.test.ts`; and server-side RBAC, attachment security, taxonomy/catalog, enrichment, event lifecycle, assignment guard, container snapshot, and event patch API invariants have dedicated integration tests in `packages/server/src/auth-rbac.test.ts`, `packages/server/src/attachments-security.test.ts`, `packages/server/src/taxonomy-catalog.test.ts`, `packages/server/src/enrichment.test.ts`, `packages/server/src/event-lifecycle.test.ts`, `packages/server/src/event-assignments.test.ts`, `packages/server/src/event-containers.test.ts`, and `packages/server/src/event-patch.test.ts`.

---

## CUJ-1 — First-Run Bootstrap, Sign-In & Dashboard Triage (`/`)

1. Visiting a fresh instance with zero users renders the wrapped CLI admin bootstrap command with a **Copy command** button and disabled sign-in controls (`No users configured yet.`).
2. Once users exist, unauthenticated visits render the Sign-In card.
3. Signing in lands on the **Inventory Dashboard** with 6 KPI cards (`Assets (Units)`, `Models`, `Categories`, `Bulk & Consumables`, `Active Events`, `Open Issues`), a keyboard-accessible sortable **Categories Overview** table with humanized Schema badges, clickable **Metadata & Directory** links, **Upcoming Events** formatted in the configured `INSTANCE_TIMEZONE`, and **Recent Activity**.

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

1. Clicking **+ Add Model** opens the streamlined creation modal with **Category → Tracking Mode** auto-sync, a live preview of category **Default Physical I/O Ports** (such as `1× Mic Out (XLR 3-pin Male)` on `Microphones`), a single-control searchable **Manufacturer** combobox, optional **Model Name** (auto-suggested from `<Manufacturer> <Part #>` such as `Shure BETA52A` or from inline cable details when `Cables` is selected), collapsible **Additional Details (Optional)** (Cost, Weight, Container, Notes) and **Initial Inventory (Optional)**, and **Save & Configure →** (`Shure Beta 52A Kick Mic` / `BETA52A` navigates directly into `/models/:id?tab=specs&edit=1`, where the `Microphones` category's default `1× Output · Mic Out · XLR 3-pin Male` port is pre-seeded and the collapsed-by-default **Physical I/O Ports** editor supports in-place row **Edit**, connector-first **Connector → Signal Types** token combobox with sensible per-connector defaults like `XLR / 1/4" Combo Jack` → Mic/Line + Instrument, and numbered channel banks like `In 5–8`).
2. Clicking **+ Add Unit** opens **Add Serialized Unit** with a live next-tag placeholder (`Auto (next: 00031)`), **Quantity** batch creation (`1..50`), **Custom Name / Label** (`Beta 52A #1`), container-first **Parent Container** combobox, and collapsible **Purchase Details** (`B52-9001` created live, updating `Units (1)`, followed by opening and cancelling the `Archive / Delete` confirmation dialog so the unpriced Beta 52A remains for CUJ-11's Valuation audit).
3. Clicking any model opens a clean **Read-Only Overview** first (Model Summary, single Interconnect card, Event Readiness / Ports & Readiness—omitting hardware ports on cable models and auto-deriving cable capabilities from Interconnect—plus Manuals & Files) with unified **Edit Model** and modal-backed **+ Add Unit** actions in the hero header.
4. Clicking **Edit Model** on Overview switches into the editable metadata form with a single **Cancel / Save Changes** action bar, searchable `<sm-manufacturer-picker>`, and locked **Tracking Mode** whenever units, bulk pools, or kits reference the model (saved live).
5. Opening the **Units** tab lists serialized units (with inherited container/location paths) or bulk stock pools (with inline `−1`/`+1` and **+ Add / Adjust Stock Pool**).
6. Uploading both a PDF manual (`everse-8-user-manual.pdf`) and a `.wss-speaker.json` profile on **Files & Acoustics** renders the attachments manager **above the fold** alongside labeled frequency-response (Hz/dB ticks) and horizontal/vertical polar directivity plots (`<sm-speaker-acoustics-card>`), applying acoustic specs directly to the model via **Apply Specs to Model**.

![CUJ-3a Add Equipment Model Modal](images/cuj03-add-model-modal.png)

![CUJ-3b Model Physical I/O Ports Editor (Signal-First & Named Port)](images/cuj03-model-ports-editor.png)

![CUJ-3c Add Serialized Unit Modal](images/cuj03-add-unit-modal.png)

![CUJ-3d Model Detail Read-Only Overview](images/cuj03-model-readonly.png)

![CUJ-3e Model Detail Edit Overview Mode](images/cuj03-model-edit-overview.png)

![CUJ-3f Model Detail Units Tab](images/cuj03-model-units-tab.png)

![CUJ-3g Model Files & Acoustics Live PDF + WSS Upload](images/cuj03-model-files-acoustics.png)

---

## CUJ-4 — Defining & Stocking Cables, Snakes & Bulk/Consumable Stock (`/models/:id`, `/bulk`)

1. Opening **+ Add Model** while filtered to `Cables` embeds `<sm-interconnect-editor>` directly with a connector-first flow (picking `HDMI Plug (Male)` on End A auto-mirrors End B to `HDMI Plug (Male)`, auto-fills `HDMI` in the compact **Signal Types** token combobox, filters incompatible audio signals out of the dropdown, and auto-suggests `HDMI Cable 10 ft` when **Model Name** is left blank). Clicking **Edit Model** on **AV Specs & Readiness** opens the unified `<sm-interconnect-editor>` (**Cable / Fanout (flying lead)** vs **Box / Panel (chassis mount)** ends with smart opposite-end mirroring, compact single-row **Signal Types** token combobox paired alongside the preferred-unit length input and **Coiled cable** checkbox updating the summary live, auto-derived readiness status, sticky top **Cancel** / **Save Specs & Rules** bar, hidden redundant `Physical I/O Ports`, and manual readiness overrides tucked inside a collapsible `<details>` disclosure).
2. Saving exits edit mode on **AV Specs & Readiness** with a non-blocking toast, and switching to **Overview** confirms the persisted `30 ft coiled` interconnect summary.
3. **Bulk & Consumables** (`/bulk`) shows clickable model links, multi-pool model totals (`Model total: 16 across 2 pools`), humanized `Bulk` and `Consumable` (`Black Gaffer Tape 2"`) badges, inline direct quantity inputs + `−1` / `+1`, **+ Add / Adjust Stock Pool** modal (live existing-pool detection with **Add (`+`)** vs **Set exact (`=`)** toggle and `"12 → 14"` preview), and validated **Transfer Stock** modal (source summary banner + segmented destination picker, submitted and verified live).

![CUJ-4a Add Cable Model Modal with Smart HDMI Defaults & Auto-Naming](images/cuj04-add-cable-modal.png)

![CUJ-4b Unified Interconnect Editor](images/cuj04-interconnect-editor.png)

![CUJ-4c Saved Interconnect Persisted on Model Overview](images/cuj04-interconnect-saved.png)

![CUJ-4d Bulk & Consumable Stock Table](images/cuj04-bulk-stock.png)

![CUJ-4e Add / Set Bulk Stock Pool Modal](images/cuj04-bulk-add-modal.png)

![CUJ-4f Transfer Bulk Stock Modal](images/cuj04-bulk-transfer-modal.png)

---

## CUJ-5 — Barcode Jump, Assets Power Table, Unit Detail, Report Issue & Spec Overrides (`/assets`, `/u/:tag`)

1. Entering asset tag `00001` in the persistent top-bar **Scan tag or search catalog…** input jumps directly to `/u/00001` (`EV Everse 8 Powered Speaker · Everse 8 #1`) with its attached tote bag (`00003`, humanized `Attached` badge), live photo upload (`everse-front.png`), and humanized `Main / FOH` role.
2. **All Assets** (`/assets`) supports keyboard-accessible sorting, hierarchical location filters, humanized container mount badges (`Attached`, `Mounted`), **Select All**, batch status updates, and verified batch **Print Labels** deep-link handoff.
3. Clicking **+ Report Issue** on `00002` opens the **Report Unit Issue** modal; submitting a `Blocking` issue (`Crackling HF compression driver`) immediately marks `00002` as `Needs Repair` and displays the open blocking issue card with inline **Resolve**.
4. Viewing `00011` renders the **Read-Only Unit View** separating stored condition (`Available`) from **Current Location** (`In Container` + `Inside RF Rack A` + `Home`), with inline Code128 barcode, humanized `Mic Receiver` & `Mounted` badges, highlighted `unit` RF overrides, and collapsible **Activity Timeline**.
5. Clicking **Edit Unit** disables inherited `Home Location` while nested, uses single-control searchable comboboxes for cycle-guarded Parent Container and Supplier, syncs `unitSystem` on weight override (`Inherit from model`), and shows humanized inherited hints on **Unit Spec Overrides**.

![CUJ-5a Top-Bar Barcode Jump to Unit 00001](images/cuj05-barcode-jump.png)

![CUJ-5b All Assets Table with Batch Selection](images/cuj05-assets.png)

![CUJ-5c Unit Detail Report Blocking Issue Modal](images/cuj05-unit-report-issue.png)

![CUJ-5d Unit 00002 Marked Needs Repair Post-Issue](images/cuj05-unit-needs-repair.png)

![CUJ-5e Unit Detail Read-Only View (00011)](images/cuj05-unit-readonly.png)

![CUJ-5f Unit Detail Edit Mode (00011)](images/cuj05-unit-edit.png)

---

## CUJ-6 — Organizing Containers, Racks & Configurable Code128 Labels (`/containers`)

1. Hierarchical container tree provides clickable unit links, accurate child counts (`2 children`), humanized `Attached` / `Mounted` badges, expandable nested bulk cable rows (`▾ 4 bulk`), and weight/value rollups.
2. Clicking **Move** on any unit opens the **Move Placement** modal displaying full tag + name (`Move 00003 · Everse 8 Bag #1`) with cycle-guarded `<sm-unit-picker>` supporting both containers and attachable units (`00003` moved live onto `00002` and verified).
3. **Printable Code128 Labels** starts with **zero labels selected** by default when opened directly (preserving pre-selection from Assets batch Print Labels and across filter changes), renders uniform-height cards with custom unit subtitles, and supports **Standard Grid**, **Avery 5160** (verified full-page `@media print` 3×10 layout), and **Thermal Roll** print layouts.

![CUJ-6a Containers & Racks Tree with Expanded Bulk Contents](images/cuj06-containers.png)

![CUJ-6b Container Move Placement Modal](images/cuj06-container-move-modal.png)

![CUJ-6c Configurable Code128 Label Sheet](images/cuj06-labels.png)

![CUJ-6d Avery 5160 Code128 Labels Print Layout (@media print)](images/cuj06-labels-avery5160-print.png)

---

## CUJ-7 — Building & Managing Reusable Kits (`/kits`)

1. Displays saved gear templates with clickable model links, pinned-unit badges (`Pin: 00005`), item notes (`FOH`, `Mains`, `Main + mic runs`), **Edit**, and confirmed **Delete** (`<sm-confirm-dialog>`).
2. Clicking **Edit** opens the **Edit Gear Kit** modal preserving and editing `pinnedUnitId` and item notes (verified across save), alongside live **+ New Kit** creation and confirmed deletion.

![CUJ-7a Reusable Gear Kits List](images/cuj07-kits.png)

![CUJ-7b Edit Gear Kit Modal](images/cuj07-kit-edit-modal.png)

---

## CUJ-8 — Event Planning, Creation, Readiness, Waivers & Container Exclusions (`/events`, `/events/:id`)

1. **Events & Pack Lists** (`/events`) groups events into **Upcoming & Active** and **Past & Closed**, displays full `Start – End` windows, surfaces `Overlaps: Courtyard Jazz Quartet` warning pills on overlapping shows, and provides **Duplicate** and **+ New Event**.
2. Submitting **+ New Event** creates `Repair Bench: EW-D Ch 2` (`Repair` kind) live; applying `Small Acoustic PA` via the searchable `<sm-kit-picker>` merges kit items with pinned `00005`; **Back to Planned** confirmation and duplicating + confirmed **Cancel Event** (enforcing closed-event notes-only immutability) populate **Past & Closed**.
3. Opening **Civic Center Summer Gala** shows the formatted window with timezone abbreviation (`PDT`), venue, address, client, contact, crew notes, verified **Export WSS** / **Import WSS** round-trip, humanized `Manual` source pills, inline unit pinning & line notes, unified inline `▸ Contains 2 units + 1 bulk pool` container disclosure with health badges, **Cable & RF Readiness**, and **Availability & Conflicts**.
4. Clicking **Edit Event** opens the unified timezone-consistent event metadata & crew notes editor.
5. Clicking **Waive (House)** on `Speaker Stand` shows `2 needed · 2 waived (house)` + **Clear Waiver**, and expanding `▾ Contains 2 units + 1 bulk pool` directly under the Gear List lets admins **Exclude** broken `00012 (EW-D Ch 2)` (`Needs Repair`, `Blocking Issue`) cleanly without a duplicate side panel.

![CUJ-8a Events & Pack Lists Directory with Overlap Warnings](images/cuj08-events-list.png)

![CUJ-8b New Event Modal](images/cuj08-new-event-modal.png)

![CUJ-8c Live Repair Event with Applied Gear Kit](images/cuj08-repair-event.png)

![CUJ-8d Event Plan & Readiness](images/cuj08-event-plan.png)

![CUJ-8e Edit Event Modal](images/cuj08-event-edit-modal.png)

![CUJ-8f House Waiver Applied & Container Child Excluded](images/cuj08-event-overrides-waiver.png)

---

## CUJ-9 — Packing, Print Pack Sheet, Offline Mode, `409` Gates & Return Lifecycle (`/events/:id` → `Pack & Return`)

1. While an event is `planned`, **Pack & Return** presents **Start Packing** alongside an expanded **Planned Gear Preview** showing mounted/contained children (`00011`, excluded `00012`, and `Container Bulk` XLRs) and consumables (`Black Gaffer Tape 2"`).
2. Clicking **Start Packing** materializes the pack snapshot: scanning unplanned `00020` triggers the `409` **Unplanned Gear — Add to Event?** gate; scanning `00001` assigns & packs it (auto-nesting `↳ 00003`), then **`Pack + Contents`** on `00001` packs `00003` in one batch; `00010` offers both individual `Pack` and **`Pack + Contents`** (packed individually so `00011` stays unpacked); green `✓ Packed` states highlight progress while hiding dead `Return` buttons during Packing; and **Bulk & Consumable Items** distinguishes bound warehouse pools (`From Main Warehouse › Cable Bin A`, `Packed: 1/2`) from container contents (`In 00010 · RF Rack A`) with stock-capped quantities.
3. Switching to `@media print` renders the full-page 3-section fixed-column **Pack Sheet** (`<sm-event-pack-sheet>`): **1. Serialized Gear & Containers** (nested child units, container bulk, and struck-through `EXCLUDED` mounted children), **2. Unassigned Serialized Gear** (write-in blanks), and **3. Loose Bulk & Consumables** (resolved storage bin, `—` IN for consumables), plus effective unit weight, replacement value, and print timestamp.
4. Clicking **Pin Offline** caches the read-only venue bundle so switching offline displays the **Offline — Read-Only Venue Mode** banner while preserving accurate pack/return status badges.
5. Attempting **Mark Packed** with unchecked items triggers the server `409` **Incomplete Pack — Confirm Transition** modal enumerating both unpacked units (`00011`: `Not packed`) and unassigned serialized models (`EV Everse 8`: `1 of 2 assigned`, `SQ-5`: `0 of 1 assigned`) plus provenance-labeled bulk items.
6. Advancing to **Load Out (On Site)** shows static `Packed` badges on packed units, hides `Return` on never-packed units (`00011`, labeled `Not packed`), and provides individual `Return` plus **`Return + Contents`** shortcuts (`00001` + attached `00003` returned together via **`Return + Contents`**; `00010` and `1×` loose XLR left unreturned).
7. Attempting **Mark Returned** triggers the server `409` **Unreturned Items — Confirm Return** modal listing **only** packed-and-unreturned items (`00010` + `1× XLR Cable 25 ft`; already-returned `00003` and never-packed `00011` are programmatically verified absent), offering both **Mark unreturned serialized units as Missing** and **Deduct unreturned bulk items from stock (write off loss)**.
8. Confirming transitions the event to `Returned`: DB assertions verify `00010` is `Missing`, unpacked `00011` remains `Available`, consumable `Black Gaffer Tape 2"` auto-decremented `10 → 8`, and written-off `XLR Cable 25 ft` decremented `12 → 11` (sidebar total `26 → 23`).

![CUJ-9a Pack & Return in Planned State with Container Preview](images/cuj09-event-pack-planned.png)

![CUJ-9b Active Packing Mode with Serialized & Bulk Check-Off](images/cuj09-event-pack-active.png)

![CUJ-9c Dedicated Printable Pack Sheet (@media print)](images/cuj09-event-pack-sheet-print.png)

![CUJ-9d Offline Venue Mode](images/cuj09-event-offline.png)

![CUJ-9e 409 Incomplete Pack Confirmation Modal](images/cuj09-event-pack-confirm409.png)

![CUJ-9f On-Site Active Return Check-Off](images/cuj09-event-return-active.png)

![CUJ-9g 409 Unreturned Items Confirmation Modal](images/cuj09-event-return-confirm409.png)

![CUJ-9h Completed Returned Event State](images/cuj09-event-returned.png)

---

## CUJ-10 — RF Coordination & Maintenance Issues Resolution Loop (`/rf`, `/issues`)

1. **RF Overview** displays friendly family names (`Sennheiser EW-D`), `Unmatched Mic (RX 1 / TX 0)` warnings, standardized `ch` tallies, clickable asset/model/event links, and `Needs Repair` + `Blocking Issue` status badges.
2. **Maintenance & Issues** defaults to the **Open** tab (`Open (2)`) listing open blocking issues (`00002` created in CUJ-5 and seeded `00012`) with an **Affected Upcoming Events** column linking directly to impacted shows (`Courtyard Jazz Quartet`).
3. Clicking **Resolve** on `00002` opens the **Resolve Issue** modal with optional **Resolution Notes** and a pre-checked **Also mark unit Available** checkbox (since it is the last open blocking issue on a `Needs Repair` unit); submitting resolves the issue, restores `00002` to `Available`, and renders the recorded notes + **Reopen** button under **Resolved (1)**.

![CUJ-10a RF & Wireless Overview](images/cuj10-rf.png)

![CUJ-10b Maintenance & Issues (Open Blocking Issues)](images/cuj10-issues.png)

![CUJ-10c Resolve Issue Modal with Resolution Notes & Unit Recovery](images/cuj10-issue-resolve-modal.png)

![CUJ-10d Maintenance & Issues Resolved Tab (Post-Resolve)](images/cuj10-issues-resolved.png)

---

## CUJ-11 — Taxonomy CRUD, Insurance Valuation & AI Enrichment Review (`/taxonomy`, `/valuation`, `/enrichment`)

1. **Taxonomy → Categories** displays `New category name`, spec schema bindings, humanized `Serialized` / `Bulk` / `Consumable` default tracking modes, configured default port count badges (`1 default port`), singular/plural model counts (`1 model`), and inline create/edit/delete controls. Clicking **Edit** on a non-cable category opens **Edit Category** with editable **Default Physical I/O Ports** (`<sm-port-list-editor>`, **Load schema defaults**, and **Apply to N models with no ports** to backfill unported existing models without overwriting customized ones).
2. **Taxonomy → Locations** supports creating/editing **Parent Location**, displays hierarchical parent/child indentation (`↳ Cable Bin A` under `Main Warehouse`), and executes **Merge & Delete** live — displaying the count of moved units, bulk pools, and sub-locations and safely reparenting child locations before deleting the old location.
3. **Taxonomy → Connector Types** provides search & family filtering, humanized `Male`/`Female` genders, an inline `warn` compatibility legend, and an **Edit Connector** modal (`trs-6.35-m`) powered by `<sm-connector-multi-picker>`.
4. **Insurance & Valuation** displays updated post-write-off totals, right-aligned financials with a **Total** footer row, and an inline **Missing Cost Audit** table listing every unpriced unit/model with direct clickable links matching the KPI count 100%.
5. **AI Enrichment Review Queue** provides Select-All checkboxes, formats null values as `—`, renders **Physical I/O Ports** diffs as a stacked list (`1× Output · Mic Out · XLR 3-pin Male (xlr-3m)`), lists staged **Proposed Attachments** (`Shure-SM58-User-Guide.pdf` with `Manual PDF` badge, size, source URL, **Preview ↗**, and per-file checkboxes), submits **Approve Selected (2 of 3)** live on Shure SM58, and confirms **Reject** via a single `<sm-confirm-dialog>` on Allen & Heath SQ-5.

![CUJ-11a Taxonomy Categories](images/cuj11-taxonomy-categories.png)

![CUJ-11b Taxonomy Edit Category & Default Physical I/O Ports](images/cuj11-taxonomy-category-edit.png)

![CUJ-11c Taxonomy Location Hierarchy & Merge/Delete Modal](images/cuj11-taxonomy-location-merge.png)

![CUJ-11d Taxonomy Connector Types](images/cuj11-taxonomy-connectors.png)

![CUJ-11e Taxonomy Edit Connector Modal (trs-6.35-m)](images/cuj11-taxonomy-connector-edit.png)

![CUJ-11f Insurance & Valuation](images/cuj11-valuation.png)

![CUJ-11g AI Enrichment Review Queue (Partial Selection)](images/cuj11-enrichment.png)

---

## CUJ-12 — Settings, Real Sign-Out → Crew RBAC, Mobile Drawer & Dark Theme (`/settings`, `crew`)

1. **Settings** (Admin) persists **Theme** and **Measurement Units** (`Metric (kg, m)` verified across reload), supports **Change Password**, and manages scoped/expiring **MCP / CLI API Tokens** with humanized scope pills (`Catalog Read`, `Enrichment Propose`, `Events Read`), an explicit amber warning banner when **Full Admin** is selected, **Dismiss**, and confirmed **Revoke**.
2. Clicking **Sign out** from `/settings` revokes the server session, clears toasts and offline caches, and resets the route to `/`; signing in as `crew` lands cleanly on the **Crew Dashboard** (hiding `Taxonomy`, `Valuation`, `Enrichment`, and costs; routing `Categories` to `/catalog`) and enforces deep-link route guards (`/valuation` redirects to `/`).
3. **Crew Unit Detail** (`/u/00001`) allows live issue reporting (`Minor scuff on grill corner`, `Info`) and photo upload while hiding `Edit Unit`, `Delete Unit`, `Purchase Cost`, `Order #`, `Purchase Date`, and `receipt` attachments.
4. **Crew Settings** (`/settings`) renders a clean single-column layout (`560px` max-width) for Display Preferences and verified live **Change Password** while hiding admin-only **MCP / CLI API Tokens**.
5. **Crew Event Pack Mode** (`Courtyard Jazz Quartet`) hides admin-only controls (`Edit Event`, `Export WSS`, `Back to Planned`, `Cancel Event`), surfaces `Needs Repair` / `Blocking Issue` and `Open issue: Loose BNC antenna jack` inline on `00012`, and triggers + verifies the server-enforced `409` **Unit Has Blocking Issue / Needs Repair** (`Override & Pack`) flow when scanning `00012`.
6. **Mobile (`390×844`)** renders a compact 1-row sticky topbar (`☰ Menu`, `StageManifest`, expandable `🔍` search/scan toggle), a native `<dialog>` slide-over navigation drawer with user identity & `Sign out` pinned to the bottom, `>= 44px` touch targets, and responsive 2-column **Unit Detail** and **Pack Mode** layouts.
7. **Dark Theme** verifies WCAG AA contrast (`>= 4.5:1` filled primary buttons and distinct input/card borders) across both **Dashboard** and **Pack Mode**.

![CUJ-12a Admin Settings, Scoped API Token Mint & Full Admin Warning](images/cuj12-settings.png)

![CUJ-12b Crew Role Dashboard (Post Real Sign-Out)](images/cuj12-crew-dashboard.png)

![CUJ-12c Crew Role Unit Detail with Live Reported Issue](images/cuj12-crew-unit-detail.png)

![CUJ-12d Crew Role Settings (No API Tokens)](images/cuj12-crew-settings.png)

![CUJ-12e Crew Event Pack Mode with Inline Blocking Warning](images/cuj12-crew-pack.png)

![CUJ-12f Crew Pack Mode 409 Blocking Issue Override Modal](images/cuj12-crew-override-modal.png)

![CUJ-12g Mobile Viewport (390×844) Pack Mode](images/cuj12-mobile-pack.png)

![CUJ-12h Mobile Native Slide-Over Navigation Drawer](images/cuj12-mobile-drawer.png)

![CUJ-12i Mobile Unit Detail (390×844)](images/cuj12-mobile-unit.png)

![CUJ-12j Dark Theme Dashboard](images/cuj12-dark-mode.png)

![CUJ-12k Dark Theme Event Pack Mode](images/cuj12-dark-pack.png)

---

## CUJ-13 — Event Patch Lists, Multi-Hop Routing, Festival Changeover Matrix & Two-Tier Readiness (`/events/:id` → `Patch List`)

1. **Multi-Hop Patch Devices, Stereo Pair & Input/Output Patching:** Open `Summer Park Festival` → **Patch List**; quick-add `Allen & Heath SQ-5 Console` (`mixer`) from the Event Pack List, then add `DX168 Stagebox` (`upstream → SQ-5`, `100 ft` trunk) and `SL 6x2 Subsnake` (`upstream → DX168 Ch 1`); enable **Festival House Base** and add a Stereo Input Pair (`Orchestra Main L / R`, `Neumann KM 184 Condenser` auto-enabling `48V`, `Extra-Tall / Light Stand` + note `"K&M Stereo Bar"`, _"Share single stand"_ checked so `Ch 2` links `↳ Shared w/ Ch 1 (Orchestra Main L)` and both resolve the full 3-hop chain `SL 6x2 Subsnake Ch 1 → DX168 Stagebox Ch 1 → Allen & Heath SQ-5 Console Ch 1`); add `Kick`, `Lead Vox`, Stereo `Main PA L/R`, and `Wedge 1 (Vox)`.
2. **Live Hardware Validation & Patch Row Details Modal:** Route `Wedge 1` through a send-only `SoundTools CAT Box 4-Ch Send`, disable `48V` on `Neumann KM 184`, collide `Ch 3` onto `SL 6x2 Subsnake Ch 2`, and specify a `50 ft` XLR run (vs packed `25 ft` XLRs); expand the collapsible **Hardware & Cable Validation** banner asserting `duplicate_hop_channel`, `hop_direction_mismatch`, `missing_phantom_48v`, and `cable_too_short` diagnostics (sorted errors first) alongside red/amber row indicators; open **Patch Row Details** (`Owner`, `Multi-Act Changeover Mode`, `Shared Stand With Channel`, `Stand / Mount Note`, `Signal Type`, `Explicit Cable Model`, and `Custom Multi-Hop Routing Chain Override`); restore `Wedge 1` + remove the send-only CAT Box and resolve all issues so error diagnostics clear to 0.
3. **Festival Base Inheritance, Clone Act & Changeover Matrix:** Add **Act 1: Opener** inheriting Festival House Base, mark `Kick` as **Unused**, **Override** `Lead Vox` to `Neumann KM 184` (`+48V ON`), **Clone Act** into **Act 2: Headliner**, revert `Kick`, add a `Dedicated Pre-Wired` guest channel (`Ch 5 Headliner Sax`), and switch to **Changeover Matrix** verifying amber swap highlights (`+48V ON`), compact per-cell routing chains, guest addition badges (`Guest`), and struck-through `Unused` cells.
4. **Cross-Act Peak Rollup, Pack List Sync & Two-Tier Cable Readiness:** Open **Rollup & Sync** confirming `Shared w/ Ch 1` counts **1** `Extra-Tall / Light Stand` (never double-counted), `Rigging: K&M Stereo Bar`, peak gear, `Shielded Cat6 EtherCON 100 ft` trunk suggestion, and peak `+4` `XLR Cable 25 ft` (never double-counted across acts); click **Sync Selected to Event Pack List**; switch to **Plan & Readiness** verifying synced items appear in the Gear List, `Mic Stand` readiness is `OK`, and the **Length-Verified in Patch List** Two-Tier Cable Readiness handoff card suppresses duplicate `XLR Cable` rows.
5. **Printable Patch Sheet (`@media print`):** Capture full-page **Print Patch Sheet** under emulated print media confirming Input Patch, Output / Mix Patch, Multi-Hop Device Map, Event Stand & Rigging Summary, and multi-act Festival Changeover Matrix (both `Inputs` and `Outputs / Mixes` tables) with zero screen chrome.
6. **On-Site Admin Edit, Crew Offline Read-Only, Mobile (`390×844`) & Dark Mode:** Advance `Summer Park Festival` to `on_site`, verify `admin` can still make soundcheck edits on the Patch List while **Peak Rollup** shows the locked Pack List Sync notice; sign in as `crew`, click **Pin Offline**, go offline (`Offline — Read-Only Venue Mode`), open **Patch List** confirming full read-only access (including persisted Act 2 soundcheck notes, offline Changeover Matrix, read-only offline Peak Rollup modal, and offline `@media print` Patch Sheet) with zero edit/sync controls, and verify `390×844` mobile dark-mode layout auto-collapses Patch Devices so Channel 1 is immediately visible above the fold with zero horizontal page overflow.

![CUJ-13a Event Patch List with Multi-Hop Topology, Stereo Pair & Structured Shared Stand](images/cuj13-patch-single.png)

![CUJ-13b Live Hardware & Cable Validation Banner](images/cuj13-patch-validation.png)

![CUJ-13c Patch Row Details Modal (Ownership, Changeover, Shared Stand & Custom Hops)](images/cuj13-patch-row-modal.png)

![CUJ-13d Side-by-Side Festival Changeover Matrix](images/cuj13-patch-festival-matrix.png)

![CUJ-13e Cross-Act Peak Rollup & Pack List Sync Preview Modal](images/cuj13-patch-rollup-sync.png)

![CUJ-13f Two-Tier Cable Readiness Handoff in Plan & Readiness](images/cuj13-two-tier-readiness.png)

![CUJ-13g Dedicated Printable Patch Sheet & Festival Changeover Matrix (@media print)](images/cuj13-patch-print.png)

![CUJ-13h Crew Offline Read-Only Patch List](images/cuj13-patch-crew-offline.png)

![CUJ-13i Mobile (390×844) Dark-Mode Event Patch List](images/cuj13-patch-mobile.png)

---

## CUJ-14 — Interactive 2D Stage Plot, 3D Verticality, AC Power Budgeting & Advancing Packet (`/events/:id` → `Stage Plot`)

1. **Interactive SVG Stage Plot Canvas & Festival Base Layer:** Open `Summer Park Festival` → **Stage Plot**; verify the shared **Festival House Base** stage layout (32 ft × 20 ft stage + 14 ft Audience/FOH zone) with placed PA mains (`Main L`, `Main R` at 6 ft elevation), `Mains Tree (Ch 1–2)` station at 10 ft elevation, `Drums Riser`, `Guitar Rig`, `DX168 Stagebox`, `SL Strip` (15 ft built-in cord), `FOH SQ-5` console, and two labeled Venue Power Drops (`SL 20A` and `SR 20A`, each `20A / 120V`, `2× NEMA 5-15R Outlet`); verify only unplaced Patch List devices/channels appear in **Place from Patch List**.
2. **3D Verticality & Cable Run Inspector:** Select `Mains L XLR` on the canvas verifying the selection halo, full 3D length breakdown (`Total: 26 ft (11.4 horiz + 10.0 elev/vert + 4.1 slack)`), human-readable inventory verdict (`Match: Too short (max 25 ft)`), healthy blue signal run (`Kick XLR · 13ft`) alongside red shortfall runs, `Cord Ownership`, and `Sync Length to Patch Row` controls.
3. **Venue Power Drop Inspector & Multi-Act Festival Base Inheritance:** Select `SR 20A` to inspect voltage (`120V`), breaker rating (`20A`), and NEMA receptacle slots; switch to an individual act verifying inherited Festival Base nodes, place an unplaced channel from **Place from Patch List**, and save the updated Stage Plot.
4. **AC Power Schedule & Cable Verification:** Verify the **AC Power Schedule & Cable Verification** panel showing `SL 20A` (`36%`, green bar, `7.2A · 860W`), `SR 20A` (`83%`, amber bar, `16.7A · 2000W`), errors sorted before warnings (`Mains L XLR`, `SLink Trunk`, `SR 20A` >80% continuous load warning, and unpowered `FOH SQ-5` warning).
5. **Unified Advancing Packet Modal, `@media print`, Mobile (`390×844`) & Dark Mode:** Open **Advancing Packet**, select Stage Plot + AC Power Circuit Schedule + Patch Sheet, capture the modal and US Letter Portrait `@media print` confirming crisp vector SVG, circuit panel sub-labels, `83% ⚠ >80%` amber highlight, and clean section breaks into the full Patch Sheet & Festival Changeover Matrix; verify zero horizontal page overflow at `390×844` mobile and accessible dark-mode contrast on the Stage Plot canvas and power schedule.
6. **Multi-Tap Stringer & AC Electrical Ratings Editor:** Open `50ft 5-Tap Stage Stringer` → **AV Specs & Readiness** → **Edit Model** to verify intermediate stringer taps (`10 ft`, `20 ft`, `30 ft`, `40 ft`) and the context-gated **AC Electrical Ratings** card (`5 AC outlets (from ports/ends)`, `Max Pass-Through / Strip (A): 15`) positioned below ports/interconnect.

![CUJ-14a Interactive 2D Stage Plot Canvas & AC Power Schedule (Light Mode)](images/cuj14-stage-plot-canvas.png)

![CUJ-14b Signal Cable Run Inspector with 3D Verticality Breakdown & Selection Halo](images/cuj14-stage-plot-run-inspector.png)

![CUJ-14c Venue Power Drop Inspector (Voltage, Breaker & Receptacle Outlets)](images/cuj14-stage-plot-drop-inspector.png)

![CUJ-14d Print Advancing Packet Configuration Modal](images/cuj14-advancing-modal.png)

![CUJ-14e Unified Printable Advancing Packet — Stage Plot, AC Power Schedule & Patch Sheet (@media print)](images/cuj14-advancing-print.png)

![CUJ-14f Mobile (390×844) Stage Plot & Responsive AC Power Schedule](images/cuj14-stage-plot-mobile.png)

![CUJ-14g Interactive 2D Stage Plot Canvas & AC Power Schedule (Dark Mode)](images/cuj14-stage-plot-dark.png)

![CUJ-14h Multi-Tap Stringer Interconnect & AC Electrical Ratings Editor](images/cuj14-stringer-ac-editor.png)

---

## CUJ-15 — User-Editable Stand & Mount Types Taxonomy (`/taxonomy` → Patch List & Stage Plot)

1. **Manage Stand & Mount Types (`/taxonomy`):** Open **Taxonomy & Directory** → **Stand Types** confirming all 10 built-in stand/mount types (`Tall Boom` 5 ft, `Extra-Tall / Light Stand` 10 ft, `Catalog Only` speaker/utility mounts, etc.); create a custom `Overhead Choir Boom` (`12 ft` default elevation, `Show in Patch List` enabled, note `Counterweighted 12ft boom`) and confirm its `Custom` badge and `Patch List & Catalog` scope pill.
2. **Immediate Propagation to Patch List & Stage Plot Auto-Elevation:** Open `Summer Park Festival` → **Patch List**, add a `Choir OH` channel, select `Overhead Choir Boom` from the dynamic stand dropdown, switch to **Stage Plot**, place `Choir OH` from the **Place from Patch List** tray, and confirm its elevation automatically defaults to `↑12ft`.

![CUJ-15 Stand & Mount Types Taxonomy with Custom Overhead Choir Boom](images/cuj15-taxonomy-stands.png)

---

## CUJ-16 — Transactional Model Merge (`/models/:id` → `Merge…`)

1. **Impact Preview & Blank Spec Fill:** Open a duplicate serialized model (`Shure SM58 (Duplicate Import)`), click **Merge…**, select `Shure SM58` in the searchable `<sm-model-picker>`, and verify the live Impact Preview (units, bulk pools, kits, events, patch devices/rows, stage plot references, attachments, AI proposals) plus the **Fill blank target fields from source model** checklist.
2. **Atomic Execution & Redirect:** Click **Merge & Delete Source**; verify all units, references, and blank target metadata move atomically to `Shure SM58`, the source model is deleted, and the app navigates directly to the surviving target model.

![CUJ-16 Transactional Model Merge Modal with Live Impact Preview](images/cuj16-model-merge.png)

---

## CUJ-17 — Targeted Bulk Edit (`/assets` & `/catalog`)

1. **All Assets Bulk Edit (`/assets`):** Multi-select serialized units in the All Assets table, click **Bulk Edit…** in the action bar, set wireless **RF Band** / **RF Range (MHz)** spec overrides and an appended shop note, and apply atomically across all selected units.
2. **Catalog Bulk Edit (`/catalog`):** Multi-select catalog models in the Equipment Catalog table, click **Bulk Edit…**, and batch-update Category/Manufacturer or **Apply Category Default I/O Ports** to unported models.

![CUJ-17a All Assets Targeted Bulk Edit Modal (Status, RF Spec Overrides & Notes)](images/cuj17-assets-bulk-edit.png)

![CUJ-17b Equipment Catalog Targeted Bulk Edit Modal (Category, Manufacturer & Default Ports)](images/cuj17-catalog-bulk-edit.png)

---

## CUJ-18 — Unit-Level & Batch AI Enrichment (`/enrichment` → `Units` & Batch Review)

1. **Units Tab & Per-Field Diff Cards:** Open **AI Enrichment Review Queue** (`/enrichment`), switch to the **Units (2)** tab confirming unit-level diff cards with asset tags, model names, per-field `Serial Number`, `RF Band`, `RF Range (MHz)`, `Notes`, and custom spec override checkboxes.
2. **Batch Review Bar:** Check **Select all visible** to surface **Approve Selected (2)** and **Reject Selected (2)**, execute **Approve Selected (2)**, and verify both non-stale proposals apply cleanly and clear the queue.

![CUJ-18 Unit-Level AI Enrichment Review Queue & Batch Approval Bar](images/cuj18-enrichment-units.png)

---

## CUJ-19 — Shareable & Revocable Read-Only Links (`/events/:id` → `/share/:token` → `/settings`)

1. **Create Single-Act Share Link:** From `Summer Park Festival`, click **Share Link**, label it `Summer Park — Headliner Advancing`, scope it to the single Headliner act (excluding other acts and redacting internal notes by default), and click **Create & Copy Link**.
2. **Unauthenticated Public Read-Only View (`/share/:token`):** Open the generated link in a fresh unauthenticated browser context confirming the branded read-only header, zero sidebar/admin chrome, single-act Stage Plot SVG with **Export SVG** & layer toggles, AC Power Schedule, Patch List, and `Cache-Control: no-store`.
3. **Usage Audit & Instant Revoke (`/settings`):** Open **Settings → Shareable Read-Only Links**, verify `Views: 1`, expand **Access Log** confirming the `Human` visit entry, click **Revoke**, and confirm status flips to `Revoked` (returning `410 Gone` immediately).

![CUJ-19a Create Shareable Read-Only Link Modal](images/cuj19-share-modal.png)

![CUJ-19b Public Unauthenticated Single-Act Event Advancing Share View](images/cuj19-share-public-event.png)

![CUJ-19c Settings Shareable Read-Only Links Audit Table & Access Log](images/cuj19-share-settings.png)

---

## CUJ-20 — Typed AV Specs, Hygiene Cleanup & Metadata Enrichment (`/models/:id`, `/enrichment`)

1. **Non-Blocking Spec & Port Hygiene Warnings (`/models/:id`):** Open a migrated microphone model (`MKE 2 Gold (Legacy Import)`) carrying a stale non-schema key (`monoInputs`) and a `Lavalier` vs. `xlr-3m` default-port mismatch; confirm the **Spec & Port Hygiene Warnings (2)** banner renders with one-click **Move unknown keys to Custom** and **Remove stale keys** actions, and verify **Power & Physical Traits** (`Power Draw (W): 2`) alongside the typed `Structured AV Specs` card. Clicking **Move unknown keys to Custom** clears the `monoInputs` warning live.
2. **Metadata Cleanup & Key Deletion Enrichment (`/enrichment`):** Review a staged model cleanup proposal renaming the model (`Sennheiser MKE 2 Gold Lavalier`), populating `Model / Part Number` (`MKE 2-EW Gold`), updating typed acoustic fields (`Freq Min`/`Freq Max`, `Mic Type`, `Pickup Pattern`), swapping the port to `LEMO 3-pin Plug (Male)`, and proposing explicit deletion (`Remove key` red-strikethrough badge) of `specs.custom.monoInputs`; click **Approve All** to apply atomically.

![CUJ-20a Model Spec & Port Hygiene Warnings Banner and Power & Physical Traits](images/cuj20-hygiene-and-typed-specs.png)

![CUJ-20b Typed AV Specs Edit Mode (Selects, Multi-Select Pickup Pattern Chips & Power/Rack Traits)](images/cuj20-typed-specs-edit.png)

![CUJ-20c Model Metadata Cleanup & Null Spec Key Deletion in Enrichment Queue](images/cuj20-enrichment-cleanup.png)

---

## CUJ-21 — Numeric RF MHz Overlap Detection & Empty Bulk Pool / Model Deletion (`/rf`, `/models/:id`)

1. **Numeric RF MHz Overlap Warnings (`/rf`, Light & Dark Mode):** Open **RF & Wireless Overview** with two wireless groups whose `rfMinMhz`–`rfMaxMhz` bounds intersect (`Q1-6` `470–526 MHz` and `R1-6` `520–576 MHz`); confirm numeric MHz range pills on each band header and the **Frequency Overlap Warnings (1)** card highlighting `520–526 MHz shared between Q1-6 (470–526 MHz) and R1-6 (520–576 MHz)` in both Light and Dark themes.
2. **Mixed-Qty Bulk Stock Pool Removal & Permanent Bulk Model Deletion (`/models/:id`):** Open a bulk model (`White Spike Tape 1/2"`) with both an active pool (`4`) and an unreferenced `0`-qty pool; confirm aligned `Transfer` / `Remove Pool` rows, click **Remove Pool** to delete the empty pool cleanly, then zero the remaining pool and verify **Delete Model** opens the permanent delete confirmation dialog.

![CUJ-21a RF Overview with Numeric MHz Bounds & Frequency Overlap Warnings](images/cuj21-rf-overlaps.png)

![CUJ-21b RF Overview Frequency Overlap Warnings in Dark Mode](images/cuj21-rf-overlaps-dark.png)

![CUJ-21c Bulk Model with Mixed Active & Empty 0-Qty Pools Showing Remove Pool](images/cuj21-bulk-empty-pool-delete.png)
