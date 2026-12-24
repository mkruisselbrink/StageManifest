<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# RF Overview, Issues, Taxonomy, Valuation, Enrichment & Crew RBAC

RF coordination, maintenance issue resolution, taxonomy CRUD & hierarchical location merge, insurance valuation & missing-cost audit, AI enrichment selective approval, settings/tokens, crew RBAC redaction, mobile drawer, and dark mode.

- **Back to index:** [CUJ Index](README.md)
- **Executable spec:** [`docs/scripts/cuj-admin-and-rbac.ts`](../../docs/scripts/cuj-admin-and-rbac.ts)
- **Coverage:** 3 journeys · 22 Retina screenshots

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
3. **Taxonomy → Connector Types** provides search & family filtering, humanized `Male`/`Female` genders, an inline `warn` compatibility legend, live creation of a matching connector pair (`lemo-5f` + `lemo-5m`) verifying automatic bidirectional **Mates With** syncing onto the existing counterpart row, and an **Edit Connector** modal (`trs-6.35-m`) powered by `<sm-connector-multi-picker>`.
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
5. **Crew Event Pack Mode** (`Courtyard Jazz Quartet`) hides admin-only controls (`Edit Event`, `SpeakerSim (.wss)`, `Back to Planned`, `Cancel Event`), surfaces `Needs Repair` / `Blocking Issue` and `Open issue: Loose BNC antenna jack` inline on `00012`, and triggers + verifies the server-enforced `409` **Unit Has Blocking Issue / Needs Repair** (`Override & Pack`) flow when scanning `00012`.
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
