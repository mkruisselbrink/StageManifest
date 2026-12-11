# StageManifest Critical User Journeys (CUJ-1 – CUJ-12)

Reproducible end-to-end **mutating** verification and visual walkthrough of all 12 Critical User Journeys implemented in StageManifest — covering first-run bootstrap, sign-in, dashboard triage, category-aware catalog browsing (table, applied facet, grid), full model & serialized unit onboarding, model editing & Units tab, live PDF manual + `.wss-speaker.json` acoustics upload with `Apply Specs to Model`, unified cable/snake interconnect editing + post-save verification, bulk stock pool creation & transfer modals, top-bar barcode jump, assets power table & blocking issue reporting, containers tree + Move modal + configurable Code128 labels, kits + Edit Kit modal, events list + New Event modal + Event Plan/Edit/Waiver/Container Exclusions, full event pack → print pack sheet → offline venue mode → `409` incomplete pack gate → on-site → return check-off → `409` unreturned gate → returned lifecycle, RF overview, maintenance issues + live Resolve loop, taxonomy categories/locations merge/connectors edit, valuation, AI enrichment review, settings + live API token mint, real `Sign out` → `crew` RBAC across Dashboard/Unit/Settings/Pack Mode, `390×844` mobile Pack Mode, and Dark Mode.

Regenerate and verify all **56** Retina screenshots at any time with:

```bash
npm run build:app && npm run docs:cujs
```

> **Note on Non-Visual Automated Coverage:** Offline `401` cache preservation / session-expiration handling is verified directly in `@stagemanifest/state` unit tests (`npx vitest run --project @stagemanifest/state`).

- Round 1 UX improvements (implemented & verified): [../design/ux-improvement-plan.md](../design/ux-improvement-plan.md)
- Round 2 UX improvements (proposed from this 56-screenshot audit, pending review): [../design/ux-improvement-plan-round2.md](../design/ux-improvement-plan-round2.md)

---

## CUJ-1 — First-Run Bootstrap, Sign-In & Dashboard Triage (`/`)

1. Visiting a fresh instance with zero users renders the CLI admin bootstrap instructions (`No users configured yet.`).
2. Once users exist, unauthenticated visits render the Sign-In card.
3. Signing in lands on the **Inventory Dashboard** with 6 KPI cards (`Assets`, `Models`, `Categories`, `Bulk Items` aligned with the sidebar `Bulk & Consumables` badge, `Active Events`, `Open Issues`), a keyboard-accessible sortable **Categories Overview** table with humanized Schema badges, **Metadata & Directory**, **Upcoming Events** with dates and venues, and **Recent Activity**.

![CUJ-1a First-Run 0-User Bootstrap Screen](images/cuj01-first-run.png)

![CUJ-1b Sign-In Screen](images/cuj01-login.png)

![CUJ-1c Inventory Dashboard](images/cuj01-dashboard.png)

---

## CUJ-2 — Browsing, Filtering & Comparing Gear in Catalog (`/catalog`)

1. Drilling into **Mixers & Interfaces** hides the redundant `CATEGORY` column, swaps generic `Specs` for `Preamps`, `Inputs` (`16 Mono / 3 Stereo`), `Outputs`, and `USB / Rec`, and surfaces `<sm-spec-filter-bar>` facets.
2. Switching to **Cables** facets directly on `specs.interconnect` (**Signal**, **Connector**, **Length**) with clean `Signal` and `Interconnect` columns and proper singular/plural counts (`1 unit`).
3. Applying a **Length** facet (`30 ft`) filters the Cables table live to `Little Bro 6x2 30ft Snake` and surfaces a `Clear (1)` reset control.
4. Switching to **Grid** mode displays all catalog models as scannable equipment cards with unit/bulk totals and weights.

![CUJ-2a Catalog Filtered to Mixers & Interfaces](images/cuj02-catalog-mixers.png)

![CUJ-2b Catalog Filtered to Cables](images/cuj02-catalog-cables.png)

![CUJ-2c Catalog with Applied Length Facet (30 ft)](images/cuj02-catalog-facet-applied.png)

![CUJ-2d Catalog Grid View](images/cuj02-catalog-grid.png)

---

## CUJ-3 — Onboarding, Inspecting & Documenting a Model (`/models/:id`)

1. Clicking **+ Add Model** opens the creation modal (`Shure Beta 52A Kick Mic` / `BETA52A` created live in this walkthrough).
2. Clicking **+ Add Unit** on the newly created model opens **Add Serialized Unit** (`B52-9001` created live, updating the tab badge to `Units (1)`).
3. Clicking any model opens a clean **Read-Only Overview** first (Model Summary, single Interconnect card with zero legacy duplication, Readiness & Ports, Manuals & Files) with unified **Edit Model** and modal-backed **+ Add Unit** actions.
4. Clicking **Edit Model** on Overview switches into the full editable metadata form (**Model Overview Edit Mode**) with dirty-state discard guards.
5. Opening the **Units** tab lists all serialized assets (or stock pools) belonging to the model with status, location, and serial numbers.
6. Uploading both a PDF manual (`everse-8-user-manual.pdf`) and a `.wss-speaker.json` profile on **Files & Acoustics** renders live frequency-response and horizontal/vertical polar directivity plots (`<sm-speaker-acoustics-card>`) and applies acoustic specs directly to the model via **Apply Specs to Model**.

![CUJ-3a Add Equipment Model Modal](images/cuj03-add-model-modal.png)

![CUJ-3b Add Serialized Unit Modal](images/cuj03-add-unit-modal.png)

![CUJ-3c Model Detail Read-Only Overview](images/cuj03-model-readonly.png)

![CUJ-3d Model Detail Edit Overview Mode](images/cuj03-model-edit-overview.png)

![CUJ-3e Model Detail Units Tab](images/cuj03-model-units-tab.png)

![CUJ-3f Model Files & Acoustics Live PDF + WSS Upload](images/cuj03-model-files-acoustics.png)

---

## CUJ-4 — Defining & Stocking Cables, Snakes & Bulk Stock (`/models/:id`, `/bulk`)

1. Clicking **Edit Model** on **AV Specs & Readiness** opens the unified `<sm-interconnect-editor>` (single preferred-unit length input with secondary metric/imperial hint, **Coiled cable** checkbox updating the summary live, domain-grouped Signal Type chips, `Flying` vs `Chassis` ends, and sticky top **Cancel** / **Save Specs & Rules** bar — with all legacy flat cable fields removed).
2. Saving returns cleanly to the **Read-Only Overview**, confirming the persisted `30 ft coiled` interconnect summary and success toast.
3. **Bulk & Consumables** (`/bulk`) shows clickable model links, multi-pool model totals (`Model total: 16 across 2 pools`), humanized `Bulk` / `Consumable` badges, inline `−1` / `+1`, **+ Add / Set Stock Pool** modal, and **Transfer Bulk Stock** modal.

![CUJ-4a Unified Interconnect Editor](images/cuj04-interconnect-editor.png)

![CUJ-4b Saved Interconnect Persisted on Model Overview](images/cuj04-interconnect-saved.png)

![CUJ-4c Bulk & Consumable Stock Table](images/cuj04-bulk-stock.png)

![CUJ-4d Add / Set Bulk Stock Pool Modal](images/cuj04-bulk-add-modal.png)

![CUJ-4e Transfer Bulk Stock Modal](images/cuj04-bulk-transfer-modal.png)

---

## CUJ-5 — Barcode Jump, Assets Power Table, Unit Detail, Report Issue & Spec Overrides (`/assets`, `/u/:tag`)

1. Entering asset tag `00001` in the persistent top-bar **Scan tag or search catalog…** input jumps directly to `/u/00001` (`EV Everse 8 Powered Speaker · Everse 8 #1`) with its attached tote bag (`00003`).
2. **All Assets** (`/assets`) supports keyboard-accessible sorting, **Select All**, batch status updates, and batch **Print Labels**.
3. Clicking **+ Report Issue** on `00002` opens the **Report Unit Issue** modal; submitting a `Blocking` issue (`Crackling HF compression driver`) immediately marks `00002` as `Status: Needs Repair`.
4. Viewing `00011` renders the **Read-Only Unit View** separating stored condition (`Status: Available`) from derived placement (`Current Placement (Derived): In Container`), with inline Code128 barcode, effective specs highlighting `UNIT` RF overrides, and a collapsible **Activity Timeline**.
5. Clicking **Edit Unit** exposes **Cancel Editing** with a dirty-state discard guard, `Inherit from model` weight placeholder, and full typed **Unit Spec Overrides**.

![CUJ-5a Top-Bar Barcode Jump to Unit 00001](images/cuj05-barcode-jump.png)

![CUJ-5b All Assets Table with Batch Selection](images/cuj05-assets.png)

![CUJ-5c Unit Detail Report Blocking Issue Modal](images/cuj05-unit-report-issue.png)

![CUJ-5d Unit Detail Read-Only View (00011)](images/cuj05-unit-readonly.png)

![CUJ-5e Unit Detail Edit Mode (00011)](images/cuj05-unit-edit.png)

---

## CUJ-6 — Organizing Containers, Racks & Configurable Code128 Labels (`/containers`)

1. Hierarchical container tree provides clickable unit links, accurate child counts (`2 children` instead of counting the rack itself), expandable nested bulk cable rows (`▾ 4 bulk`), and weight/value rollups.
2. Clicking **Move** on any unit opens the **Move Placement** modal to reparent or change attachment kind (`Mounted` / `Stored` / `Attached`).
3. **Printable Code128 Labels** removes the 60-unit cap, excludes `retired` units by default, supports search/category filtering, per-label selection checkboxes, and **Standard Grid**, **Avery 5160**, and **Thermal Roll** print layouts.

![CUJ-6a Containers & Racks Tree with Expanded Bulk Contents](images/cuj06-containers.png)

![CUJ-6b Container Move Placement Modal](images/cuj06-container-move-modal.png)

![CUJ-6c Configurable Code128 Label Sheet](images/cuj06-labels.png)

---

## CUJ-7 — Building & Managing Reusable Kits (`/kits`)

1. Displays saved gear templates with clickable model links, **Edit**, and confirmed **Delete** (`<sm-confirm-dialog>`).
2. Clicking **Edit** opens the **Edit Gear Kit** modal to rename the kit, adjust model quantities, or add/remove models (`updateKit`).

![CUJ-7a Reusable Gear Kits List](images/cuj07-kits.png)

![CUJ-7b Edit Gear Kit Modal](images/cuj07-kit-edit-modal.png)

---

## CUJ-8 — Event Planning, Creation, Readiness, Waivers & Container Exclusions (`/events`, `/events/:id`)

1. **Events & Pack Lists** (`/events`) lists upcoming events with kind filter (`All kinds`), dates, venues, clients, status badges, **Duplicate**, and **+ New Event**.
2. Clicking **+ New Event** opens the creation modal supporting Gig, Loan, and Repair event kinds.
3. Opening **Civic Center Summer Gala** shows the formatted window, venue, address, client, contact, and crew notes alongside **Edit Event**, **Import WSS**, **Export WSS**, **Pin Offline**, and **Print Pack Sheet**, plus Gear List, **Cable & RF Readiness**, **Availability & Conflicts** (including live detection of the newly reported `00002` blocking issue), and **Container Children & Exclusions**.
4. Clicking **Edit Event** opens the full metadata & crew notes editor.
5. Clicking **Waive (House)** on `Speaker Stand` resolves the shortfall with `Waived 2 (house)` + **Clear Waiver**, and clicking **Exclude** on broken `00012 (EW-D Ch 2)` removes it from this event's pack list without unmounting it from `RF Rack A`.

![CUJ-8a Events & Pack Lists Directory](images/cuj08-events-list.png)

![CUJ-8b New Event Modal](images/cuj08-new-event-modal.png)

![CUJ-8c Event Plan & Readiness](images/cuj08-event-plan.png)

![CUJ-8d Edit Event Modal](images/cuj08-event-edit-modal.png)

![CUJ-8e House Waiver Applied & Container Child Excluded](images/cuj08-event-overrides-waiver.png)

---

## CUJ-9 — Packing, Print Pack Sheet, Offline Mode, `409` Gates & Return Lifecycle (`/events/:id` → `Pack & Return`)

1. While an event is `planned`, **Pack & Return** presents a clear **Start Packing** CTA, an explanation callout, and a **Planned Gear Preview**.
2. Clicking **Start Packing** locks in a pack snapshot, expanding mounted/attached container children and displaying barcode check-off (`00001` scanned live), inline `+ Assign & pack unit…` selectors, and the **Bulk & Consumable Items** checklist (`−1` / `+1` / `Pack All` + source pool selector).
3. Switching to `@media print` renders the dedicated **Pack Sheet** (`<sm-event-pack-sheet>`) hiding navigation chrome and summarizing container groups, checkboxes, weight, and admin replacement value. _(Audit note: several print-sheet defects captured here are tracked in Round 2 P0-2.)_
4. Clicking **Pin Offline** caches the read-only venue bundle so switching offline displays the **Offline — Read-Only Venue Mode** banner with mutations cleanly disabled.
5. Attempting **Mark Packed** with unchecked items triggers the real server `409` **Incomplete Pack — Confirm Transition** modal enumerating every unpacked unit and bulk item before allowing **Confirm Anyway**.
6. Advancing through **Load Out (On Site)** enables **Return** check-offs (`00001` checked in live).
7. Attempting **Mark Returned** with unreturned items triggers the real server `409` **Unreturned Items — Confirm Return** modal with the **Mark unreturned serialized units as Missing** checkbox before completing **Confirm Anyway** → `Returned`. _(Audit note: this step uncovered the Round 2 P0-1 bug where unpacked units are incorrectly included in unreturned items.)_

![CUJ-9a Pack & Return in Planned State](images/cuj09-event-pack-planned.png)

![CUJ-9b Active Packing Mode with Serialized & Bulk Check-Off](images/cuj09-event-pack-active.png)

![CUJ-9c Dedicated Printable Pack Sheet (@media print)](images/cuj09-event-pack-sheet-print.png)

![CUJ-9d Offline Venue Mode](images/cuj09-event-offline.png)

![CUJ-9e 409 Incomplete Pack Confirmation Modal](images/cuj09-event-pack-confirm409.png)

![CUJ-9f On-Site Active Return Check-Off](images/cuj09-event-return-active.png)

![CUJ-9g 409 Unreturned Items Confirmation Modal](images/cuj09-event-return-confirm409.png)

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

1. **Taxonomy → Categories** displays spec schema bindings, default tracking modes, model usage counts, and inline create/edit/delete controls.
2. **Taxonomy → Locations → Merge & Delete** opens the safe destination-picker modal to reassign units and merge bulk pools before deleting an in-use location.
3. **Taxonomy → Connector Types** provides search & family filtering, an inline `warn` compatibility legend, and an **Edit Connector** modal (`trs-6.35-m`) powered by `<sm-connector-multi-picker>` for both `Mates With` and `Warning Mates With`.
4. **Insurance & Valuation** documents the bulk replacement-value fallback alongside Purchase Cost, Replacement Value, Missing Cost Audit, CSV export, and print.
5. **AI Enrichment Review Queue** provides per-field `Apply` checkboxes wired to `approvedFields`, friendly field labels, clickable model links, and 1-click **Approve All** (or **Approve Selected** when only a subset of fields is checked).

![CUJ-11a Taxonomy Categories](images/cuj11-taxonomy-categories.png)

![CUJ-11b Taxonomy Location Merge & Delete Modal](images/cuj11-taxonomy-location-merge.png)

![CUJ-11c Taxonomy Connector Types](images/cuj11-taxonomy-connectors.png)

![CUJ-11d Taxonomy Edit Connector Modal (trs-6.35-m)](images/cuj11-taxonomy-connector-edit.png)

![CUJ-11e Insurance & Valuation](images/cuj11-valuation.png)

![CUJ-11f AI Enrichment Review Queue](images/cuj11-enrichment.png)

---

## CUJ-12 — Settings, Real Sign-Out → Crew RBAC, Mobile Pack Mode & Dark Theme (`/settings`, `crew`)

1. **Settings** (Admin) provides **Theme**, **Measurement Units**, **Change Password**, and scoped/expiring **MCP / CLI API Tokens** (verified live by minting `Claude MCP`, showing the one-time token box with **Copy**, scope pills, and **Revoke**).
2. Clicking **Sign out** from `/settings` revokes the server session, clears toasts and offline caches, and resets the route to `/`; signing in as `crew` lands cleanly on the **Crew Dashboard** (hiding `Taxonomy`, `Valuation`, `Enrichment`, and costs) and enforces deep-link route guards (`/valuation` redirects cleanly to `/`).
3. **Crew Unit Detail** (`/u/00001`) allows `+ Report Issue` and photo upload while hiding `Edit Unit`, `Delete Unit`, and `Purchase Cost`.
4. **Crew Settings** (`/settings`) allows Display Preferences and **Change Password** while hiding the admin-only **MCP / CLI API Tokens** panel.
5. **Crew Event Pack Mode** (`Courtyard Jazz Quartet`) allows unit assignment and barcode check-off while hiding admin-only controls (`Edit Event`, `Export WSS`, `Cancel Event`).
6. **Mobile (`390×844`) Pack Mode** and **Dark Theme** capture small-screen ergonomics and dark-mode contrast across the app. _(Audit note: mobile topbar/nav crowding captured in `cuj12-mobile-pack.png` is tracked in Round 2 P1-5.)_

![CUJ-12a Admin Settings, Change Password & Scoped API Token Mint](images/cuj12-settings.png)

![CUJ-12b Crew Role Dashboard (Post Real Sign-Out)](images/cuj12-crew-dashboard.png)

![CUJ-12c Crew Role Unit Detail (No Edit/Delete/Costs)](images/cuj12-crew-unit-detail.png)

![CUJ-12d Crew Role Settings (No API Tokens)](images/cuj12-crew-settings.png)

![CUJ-12e Crew Event Pack Mode (Courtyard Jazz Quartet)](images/cuj12-crew-pack.png)

![CUJ-12f Mobile Viewport (390×844) Pack Mode](images/cuj12-mobile-pack.png)

![CUJ-12g Dark Theme Dashboard](images/cuj12-dark-mode.png)
