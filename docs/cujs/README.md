# StageManifest Critical User Journeys (CUJ-1 – CUJ-12)

Reproducible end-to-end **mutating** verification and visual walkthrough of all 12 Critical User Journeys implemented in StageManifest — covering first-run bootstrap, onboarding, catalog/interconnect editing, live `.wss-speaker.json` acoustics upload, asset management, containers & configurable Code128 labels, kits, event planning/readiness/editing, full pack/return lifecycle with real `409` confirmation gates, offline venue mode, RF/issues triage, taxonomy CRUD, valuation, enrichment review, real `Sign out` → `crew` RBAC verification, mobile Pack Mode, and Dark Mode.

Regenerate and verify all 33 Retina screenshots at any time with:

```bash
npm run build:app && npm run docs:cujs
```

See [../design/ux-improvement-plan.md](../design/ux-improvement-plan.md) for the complete record of P0/P1/P2 findings implemented and verified in this walkthrough.

---

## CUJ-1 — First-Run Bootstrap, Sign-In & Dashboard Triage (`/`)

1. Visiting a fresh instance with zero users renders the CLI admin bootstrap instructions (`No users configured yet.`).
2. Once users exist, unauthenticated visits render the clean Sign-In card.
3. Signing in lands on the **Inventory Dashboard** with 6 KPI cards (`Assets`, `Models`, `Categories`, `Bulk Items` aligned with the sidebar `Bulk & Consumables` badge, `Active Events`, `Open Issues`), a keyboard-accessible sortable **Categories Overview** table with humanized Schema badges, **Metadata & Directory**, **Upcoming Events** with dates and venues, and **Recent Activity**.

![CUJ-1a First-Run 0-User Bootstrap Screen](images/cuj01-first-run.png)

![CUJ-1b Sign-In Screen](images/cuj01-login.png)

![CUJ-1c Inventory Dashboard](images/cuj01-dashboard.png)

---

## CUJ-2 — Browsing, Filtering & Comparing Gear in Catalog (`/catalog`)

1. Drilling into **Mixers & Interfaces** hides the redundant `CATEGORY` column, swaps generic `Specs` for `Preamps`, `Inputs` (`16 Mono / 3 Stereo`), `Outputs`, and `USB / Rec`, and surfaces `<sm-spec-filter-bar>` facets.
2. Switching to **Cables** facets directly on `specs.interconnect` (**Signal**, **Connector**, **Length**) with clean `Signal` and `Interconnect` columns and proper singular/plural counts (`1 unit`).

![CUJ-2a Catalog Filtered to Mixers & Interfaces](images/cuj02-catalog-mixers.png)

![CUJ-2b Catalog Filtered to Cables](images/cuj02-catalog-cables.png)

---

## CUJ-3 — Onboarding, Inspecting & Documenting a Model (`/models/:id`)

1. Clicking **+ Add Model** opens the creation modal (`Shure Beta 52A Kick Mic` created live in this walkthrough).
2. Clicking any model opens a clean **Read-Only Overview** first (Model Summary, single Interconnect card with zero legacy duplication, Readiness & Ports, Manuals & Files) with unified **Edit Model** and modal-backed **+ Add Unit** actions.
3. Uploading a `.wss-speaker.json` profile on the **Files & Acoustics** tab renders live frequency-response and horizontal/vertical polar directivity plots (`<sm-speaker-acoustics-card>`) with one-click **Apply Specs to Model**.

![CUJ-3a Add Equipment Model Modal](images/cuj03-add-model-modal.png)

![CUJ-3b Model Detail Read-Only Overview](images/cuj03-model-readonly.png)

![CUJ-3c Model Files & Acoustics Live Upload](images/cuj03-model-files-acoustics.png)

---

## CUJ-4 — Defining & Stocking Cables, Snakes & Bulk Stock (`/models/:id`, `/bulk`)

1. Clicking **Edit Model** on **AV Specs & Readiness** opens the unified `<sm-interconnect-editor>` (single preferred-unit length input with secondary metric/imperial hint, **Coiled cable** checkbox updating the summary live, domain-grouped Signal Type chips, `Flying` vs `Chassis` ends, and sticky top **Cancel** / **Save Specs & Rules** bar — with all legacy flat cable fields removed).
2. **Bulk & Consumables** (`/bulk`) shows clickable model links, multi-pool model totals (`Model total: 16 across 2 pools`), humanized `Bulk` / `Consumable` badges, inline `−1` / `+1`, `+ Add / Set Stock Pool`, and `Transfer`.

![CUJ-4a Unified Interconnect Editor](images/cuj04-interconnect-editor.png)

![CUJ-4b Bulk & Consumable Stock](images/cuj04-bulk-stock.png)

---

## CUJ-5 — Assets Power Table, Unit Detail, Report Issue & Spec Overrides (`/assets`, `/u/:tag`)

1. **All Assets** (`/assets`) supports keyboard-accessible sorting, **Select All**, batch status updates, and batch **Print Labels**.
2. Clicking any unit (or scanning its tag / `/hardware/:snipeitId` QR code in the persistent top bar) opens the **Read-Only Unit View** separating stored condition (`Status: Available`) from derived placement (`Current Placement (Derived): In Container`), with inline Code128 barcode, effective specs highlighting `UNIT` overrides, **+ Report Issue** (available to both `admin` and `crew`), and a collapsible **Activity Timeline**.
3. Clicking **Edit Unit** exposes **Cancel Editing** with a dirty-state discard guard, `Inherit from model` weight placeholder, and full typed enum/boolean **Unit Spec Overrides**.

![CUJ-5a All Assets Table with Batch Selection](images/cuj05-assets.png)

![CUJ-5b Unit Detail Read-Only View](images/cuj05-unit-readonly.png)

![CUJ-5c Unit Detail Report Issue Modal](images/cuj05-unit-report-issue.png)

![CUJ-5d Unit Detail Edit Mode](images/cuj05-unit-edit.png)

---

## CUJ-6 — Organizing Containers, Racks & Configurable Code128 Labels (`/containers`)

1. Hierarchical tree provides clickable unit links, accurate child counts (`2 children` instead of counting the rack itself), expandable nested bulk cable rows (`▾ 4 bulk`), weight/value rollups, and quick **Move** modals.
2. **Printable Code128 Labels** removes the 60-unit cap, excludes `retired` units by default, supports search/category filtering, per-label selection checkboxes, and **Standard Grid**, **Avery 5160**, and **Thermal Roll** print layouts.

![CUJ-6a Containers & Racks Tree with Expanded Bulk Contents](images/cuj06-containers.png)

![CUJ-6b Configurable Code128 Label Sheet](images/cuj06-labels.png)

---

## CUJ-7 — Building & Managing Reusable Kits (`/kits`)

1. Displays saved gear templates with clickable model links, **Edit** modal (`updateKit`), and confirmed **Delete** (`<sm-confirm-dialog>`).

![CUJ-7 Reusable Gear Kits](images/cuj07-kits.png)

---

## CUJ-8 — Event Planning, Readiness, Conflicts & Editing (`/events/:id`)

1. Event header displays the formatted date/time window, venue, address, client, contact, and crew notes alongside **Edit Event**, **Import WSS**, **Export WSS**, **Pin Offline**, and dedicated **Print Pack Sheet**.
2. **Plan & Readiness** features empty-by-default gear picker, single-line **Apply Kit**, inline `−`/`+` quantity controls, confirmed item removal, **Cable & RF Readiness** with provenance (`Required by: ...`), **Waive (House)** / **Clear Waiver**, Quick-Add suggestions, distinct conflict badges (`Overbooked`, `Unavailable`, `Blocking Issue`) with clickable links to overlapping events, and **Container Child Exclusions**.

![CUJ-8a Event Plan & Readiness](images/cuj08-event-plan.png)

![CUJ-8b Edit Event Modal](images/cuj08-event-edit-modal.png)

---

## CUJ-9 — Packing, Bulk Check-Off, `409` Confirmation Gates & Offline Venue Mode (`/events/:id` → `Pack & Return`)

1. While an event is `planned`, **Pack & Return** presents a clear **Start Packing** CTA, an explanation callout, and a **Planned Gear Preview**.
2. Clicking **Start Packing** locks in a pack snapshot, expanding mounted/attached container children and displaying barcode check-off, inline `+ Assign & pack unit…` selectors, and the **Bulk & Consumable Items** checklist (`−1` / `+1` / `Pack All` + source pool selector).
3. Attempting **Mark Packed** with unchecked items triggers the real server `409` **Incomplete Pack — Confirm Transition** modal enumerating every unpacked unit and bulk item before allowing **Confirm Anyway**.
4. Clicking **Pin Offline** caches the read-only venue bundle so switching offline displays the **Offline — Read-Only Venue Mode** banner with mutations cleanly disabled.

![CUJ-9a Pack & Return in Planned State](images/cuj09-event-pack-planned.png)

![CUJ-9b Active Packing Mode with Serialized & Bulk Check-Off](images/cuj09-event-pack-active.png)

![CUJ-9c 409 Incomplete Pack Confirmation Modal](images/cuj09-event-pack-confirm409.png)

![CUJ-9d Offline Venue Mode](images/cuj09-event-offline.png)

---

## CUJ-10 — RF Coordination & Maintenance Issues (`/rf`, `/issues`)

1. **RF Overview** displays friendly family names (`Sennheiser EW-D`), `Unmatched Mic (RX 1 / TX 0)` warnings, standardized `ch` tallies, clickable asset/model/event links, and `Needs Repair` + `Blocking Issue` status badges.
2. **Maintenance & Issues** includes `Open / Resolved / All` filter pills, clickable unit tags with model/unit names, and an **Affected Upcoming Events** column linking directly to impacted shows.

![CUJ-10a RF & Wireless Overview](images/cuj10-rf.png)

![CUJ-10b Maintenance & Issues with Affected Upcoming Events](images/cuj10-issues.png)

---

## CUJ-11 — Taxonomy, Insurance Valuation & AI Enrichment Review (`/taxonomy`, `/valuation`, `/enrichment`)

1. **Taxonomy** supports full Create/Edit/Confirmed-Delete across all 6 tabs (including **Merge & Delete** for in-use Locations), search & family filtering on Signal/Connector Types, the shared `<sm-connector-multi-picker>` for `Mates With` / `Warning Mates With`, and an inline `warn` compatibility legend.
2. **Insurance & Valuation** clearly documents the bulk replacement-value fallback alongside Purchase Cost, Replacement Value, Missing Cost Audit, CSV export, and print.
3. **AI Enrichment Review Queue** provides per-field `Apply` checkboxes wired to `approvedFields`, friendly field labels, clickable model links, and 1-click **Approve All** / **Approve Selected**.

![CUJ-11a Taxonomy Connector Types](images/cuj11-taxonomy-connectors.png)

![CUJ-11b Insurance & Valuation](images/cuj11-valuation.png)

![CUJ-11c AI Enrichment Review Queue](images/cuj11-enrichment.png)

---

## CUJ-12 — Settings, Real Sign-Out → Crew RBAC, Mobile Pack Mode & Dark Theme (`/settings`, `crew`)

1. **Settings** provides **Theme** (`System` / `Light` / `Dark`), **Measurement Units** (`Imperial (lb, ft)` / `Metric (kg, m)`), **Change Password** (both roles), and scoped/expiring admin **MCP / CLI API Tokens** with one-click **Copy** and confirmed **Revoke**.
2. Clicking **Sign out** from `/settings` revokes the server session, clears toasts and offline caches, and resets the route to `/`; signing in as `crew` lands cleanly on the **Crew Dashboard** (no admin-only nav items or costs), enforces route guards (`/valuation` redirects cleanly to `/`), and hides admin-only event controls (`Edit Event`, `Export WSS`, `Cancel Event`) in Pack Mode.
3. **Mobile (`390×844`) Pack Mode** and **Dark Theme** render cleanly with zero clipping or contrast defects.

![CUJ-12a Settings, Change Password & Scoped API Token Mint](images/cuj12-settings.png)

![CUJ-12b Crew Role Dashboard (Post Real Sign-Out)](images/cuj12-crew-dashboard.png)

![CUJ-12c Crew Event Pack Mode](images/cuj12-crew-pack.png)

![CUJ-12d Mobile Viewport (390×844) Pack Mode](images/cuj12-mobile-pack.png)

![CUJ-12e Dark Theme Dashboard](images/cuj12-dark-mode.png)
