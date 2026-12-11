# StageManifest Critical User Journeys (CUJ-1 – CUJ-12)

Reproducible end-to-end visual walkthrough of all 12 Critical User Journeys implemented in StageManifest. Regenerate all 21 Retina screenshots at any time with:

```bash
npm run build:app && npm run docs:cujs
```

See [../design/ux-improvement-plan.md](../design/ux-improvement-plan.md) for the prioritized UX audit and improvement plan derived from these walkthroughs.

---

## CUJ-1 — Sign-In, Dashboard Triage & Category Drill-Down (`/`)

1. Unauthenticated visit renders the clean sign-in card.
2. Signing in lands on the **Inventory Dashboard** with 6 KPI cards (`Assets`, `Models`, `Categories`, `Bulk Items`, `Active Events`, `Open Issues`), a sortable **Categories Overview** table, **Metadata & Directory** summary, **Upcoming Events**, and **Recent Activity**.
3. Clicking any category row drills directly into `/catalog?category=<id>`.

![CUJ-1 Sign-In Screen](images/cuj01-login.png)

![CUJ-1 Inventory Dashboard](images/cuj01-dashboard.png)

**UX Observations:**

- Sidebar badge on `Bulk & Consumables` shows stock pool count (`2`), while the Dashboard KPI shows total bulk item count (`16`) — minor label ambiguity.

---

## CUJ-2 — Browsing, Filtering & Comparing Gear in Catalog (`/catalog`)

1. Selecting **Mixers & Interfaces** dynamically swaps the generic `Specs` column for `Preamps`, `Inputs (M/S)`, `Outputs`, and `USB / Rec`, and reveals the `<sm-spec-filter-bar>` facet bar.
2. Selecting **Cables** dynamically switches to `Signal`, `Interconnect`, and `Length` columns.

![CUJ-2 Catalog Filtered to Mixers & Interfaces](images/cuj02-catalog-mixers.png)

![CUJ-2 Catalog Filtered to Cables](images/cuj02-catalog-cables.png)

**UX Observations:**

- When filtered to a single category, the `CATEGORY` column is redundant and takes horizontal space away from spec columns.
- `Cables` filter bar currently facets only by `Length (ft)` — should also facet by **Signal Type** and **Connector**.
- Minor pluralization nit: `1 units` instead of `1 unit`.

---

## CUJ-3 — Viewing, Editing & Documenting a Model (`/models/:id`)

1. Clicking a model row opens the **Read-Only Overview** first (Model Summary, Interconnect diagram, AV Specifications, Readiness & Ports, Manuals & Files) with an **Edit Model** button in the top-right header.

![CUJ-3 Model Detail Read-Only Overview](images/cuj03-model-readonly.png)

**UX Observations:**

- Read-only layout is clean, scannable, and avoids accidental edits.

---

## CUJ-4 — Defining & Stocking Cables, Snakes & CAT Boxes (`/models/:id`, `/bulk`)

1. Opening **AV Specs & Readiness** → **Edit Specs** on a `Cables` model displays the `<sm-interconnect-editor>` (`Length`, `Coiled cable`, multi-select `Signal Types`, `End A` / `End B` with `Flying` vs `Chassis` form and connector rows).
2. **Bulk & Consumables** (`/bulk`) shows bulk stock pools with inline `-1` / `+1`, `+ Add / Set Stock Pool`, and `Transfer`.

![CUJ-4 Interconnect Editor](images/cuj04-interconnect-editor.png)

![CUJ-4 Bulk & Consumable Stock](images/cuj04-bulk-stock.png)

**UX Observations:**

- **P0:** On `Cables` models, the legacy flat `Structured AV Specs (Cables)` card (`Cable Type`, `Connectors`, `Length (ft)`, `Length (m)`, `Channels`) still renders right below the new **Interconnect** card, causing duplicate fields — and the **Save Specs & Rules** button is buried in the second card below the fold.
- In `/bulk`, clicking a model name should navigate to `/models/:id`.

---

## CUJ-5 — Finding, Inspecting, Editing & Barcode-Jumping to an Asset (`/assets`, `/u/:tag`)

1. **All Assets** (`/assets`) lists serialized units with status, nesting breadcrumbs (`↳ RF Rack A (mounted)`), purchase cost, and batch selection checkboxes.
2. Clicking a unit (or scanning its tag in the top bar) opens the **Read-Only Unit View** with derived **"Where is it now?"**, inline Code128 barcode, metadata grid, and **Effective Specifications** highlighting unit-level overrides (`UNIT` badge on `Q1-6` / `470.2–526 MHz`).
3. Clicking **Edit Unit** switches into Edit Mode including **Unit Spec Overrides**.

![CUJ-5 All Assets Table](images/cuj05-assets.png)

![CUJ-5 Unit Detail Read-Only](images/cuj05-unit-readonly.png)

![CUJ-5 Unit Detail Edit Mode](images/cuj05-unit-edit.png)

**UX Observations:**

- Raw snake_case status badges (`in_container`, `at_location`, `needs_repair`) should be humanized (`In Container`, `At Location`, `Needs Repair`).
- `Unit Spec Overrides` currently slices to the first 6 schema fields and uses plain text inputs for enum/boolean fields.

---

## CUJ-6 — Organizing Containers, Racks & Printing Labels (`/containers`)

1. Hierarchical tree shows top-level assemblies and `mounted` / `stored` / `attached` children with recursive unit, bulk, weight, and value rollups, plus **Printable Code128 Labels**.

![CUJ-6 Containers, Racks & Labels](images/cuj06-containers.png)

**UX Observations:**

- Container and child rows are not clickable links to `/u/:tag`.
- Leaf children show `1 units` (grammar nit + redundant on leaves).

---

## CUJ-7 — Building & Managing Reusable Kits (`/kits`)

1. Displays saved gear templates with item quantities and **+ New Kit**.

![CUJ-7 Reusable Gear Kits](images/cuj07-kits.png)

**UX Observations:**

- No **Edit** button on existing kits (only immediate red **Delete** without confirmation).
- Kit item model names are not clickable links to `/models/:id`.

---

## CUJ-8 — Planning an Event, Checking Cable/RF Readiness & Conflicts (`/events/:id`)

1. **Plan & Readiness** shows the Gear List, **Apply Kit** selector, live **Cable & RF Readiness** (`Short 1`, `Short 2`, `OK`), and **Availability & Conflicts** (live sweep-line overbooking warning on the SQ-5 console).

![CUJ-8 Event Plan & Readiness](images/cuj08-event-plan.png)

**UX Observations:**

- Readiness shortfalls lack inline **Waive (House Provided)** and **Quick-Add** actions even though the backend API supports them.
- `Apply Kit` button wraps awkwardly onto two lines; gear list quantities cannot be edited inline; conflict badge shows raw `error` without linking to the overlapping event.

---

## CUJ-9 — Packing, Loading Out, Returning & Offline Venue Mode (`/events/:id` → `Pack & Return`)

1. **Pack & Return** handles `planned → packing ↔ packed → on_site → returned` transitions, barcode check-offs, **Print Pack Sheet**, and **Pin Offline**.

![CUJ-9 Event Pack & Return (Planned State)](images/cuj09-event-pack.png)

**UX Observations:**

- **P0:** When an event is still `planned`, the tab shows raw lowercase transition buttons (`→ packing`, `→ cancelled`) and `Assigned Units (0)` with no explanation — making it look like the planned gear disappeared. Needs human-readable action labels (`Start Packing`) + explanation + planned item preview.

---

## CUJ-10 — RF Coordination & Maintenance Issues (`/rf`, `/issues`)

1. **RF Overview** groups wireless gear by `(systemFamily, band)` with channel tallies and RF ranges.
2. **Maintenance & Issues** lists open/resolved unit issues with severity badges and **Resolve**.

![CUJ-10 RF & Wireless Overview](images/cuj10-rf.png)

![CUJ-10 Maintenance & Issues](images/cuj10-issues.png)

**UX Observations:**

- RF Overview displays raw slug `sennheiser-ew-d` instead of `Sennheiser EW-D`, and unit tags aren't clickable to `/u/:tag`.
- Issues table unit tags aren't clickable, omit unit/model names, and lack an `Open / Resolved / All` filter.

---

## CUJ-11 — Taxonomy, Insurance Valuation & AI Enrichment Review (`/taxonomy`, `/valuation`, `/enrichment`)

1. **Taxonomy** manages Categories (with inline spec-schema assignment), Manufacturers, Suppliers, Locations, Signal Types, and Connector Types.
2. **Valuation** shows total Purchase Cost, Replacement Value, Missing Cost Audit, and category breakdown with CSV/Print export.
3. **Enrichment** displays pending AI proposals with diff preview and Approve/Reject actions.

![CUJ-11 Taxonomy Connector Types](images/cuj11-taxonomy-connectors.png)

![CUJ-11 Insurance & Valuation](images/cuj11-valuation.png)

![CUJ-11 AI Enrichment Review Queue](images/cuj11-enrichment.png)

**UX Observations:**

- Connector Types (61 rows) lacks a search/family filter, has a slightly clipped `Family` placeholder, and allows 1-click deletion of built-in connectors without confirmation.
- Enrichment Review Queue only offers `Approve All` / `Reject` (no per-field checkboxes yet) and displays raw `specs.connector` JSON strings.

---

## CUJ-12 — Crew Role Experience, Settings, Theme/Units & API Tokens (`/settings`, `crew` RBAC)

1. **Settings** configures Light/Dark theme, Imperial/Metric weights, and MCP/CLI API tokens.
2. Signing in as `crew` hides admin-only nav items (`Valuation`, `Enrichment`, cost columns) and provides read-only inventory + crew operational actions.

![CUJ-12 Settings & Preferences](images/cuj12-settings.png)

![CUJ-12 Crew Role Dashboard](images/cuj12-crew-dashboard.png)

**UX Observations:**

- **P0 (Caught by CUJ script!):** Signing out while on `/settings` (or an admin-only route) leaves the URL unchanged; when another user (`crew`) signs in, they don't land on `/` (`Inventory Dashboard`).
- **P0:** Settings is missing a **Change Password** card (even though `POST /api/auth/password` exists) and API token minting lacks scope/expiry options and helper text.
