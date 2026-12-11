# StageManifest User Guide

StageManifest is a self-hosted AV equipment inventory, event pack-list, and exact cable/RF readiness application built for live sound and production workflows.

## 1. Inventory Dashboard

Signing in lands on the **Inventory Dashboard** (`/`), summarizing total Assets, Models, Categories, Bulk Items, Active Events, and Open Issues alongside a keyboard-accessible sortable **Categories Overview** table (with humanized spec schema badges), **Upcoming Events** (with dates and venues), and **Recent Activity**. Click any category row to drill straight into filtered Models or Assets.

![StageManifest Inventory Dashboard](images/dashboard.png)

## 2. Equipment Catalog & Model Editor

The **Catalog (Models)** view (`/catalog`) defaults to a sortable **Table view** with `40×40` model thumbnails, manufacturer/part number metadata, AV spec chips, stock counts, weight, and (for `admin` users) replacement cost — plus a one-click **Grid** toggle and audit filter pills (`Containers only`, `Missing weight`, `Missing cost`). Filtering to a category hides the redundant Category column, dynamically switches to **category-specific columns** (e.g. Preamps / Inputs / Outputs / USB for Mixers, Pickup Pattern / 48V for Microphones, Signal / Interconnect for Cables), and reveals faceted spec filters (including **Signal**, **Connector**, and **Length** facets directly on structured cable/snake interconnects).

![StageManifest Catalog View](images/catalog.png)

Click **+ Add Model** to add a new model, or click any row to open the **Model Detail** page (`/models/:id`), which opens in a clean **Read-Only Overview** by default (summary metadata, unified cable/snake interconnect diagram, structured AV specs, readiness/ports summary, and attached manuals). Click **Edit Model** to switch into edit mode (protected by a dirty-state unsaved-changes guard) across **Overview** and **AV Specs & Readiness** (typed category fields, single-unit Interconnect editor with `Coiled cable` flag and grouped Signal Type chips, physical I/O ports, custom attributes, and Needs/Provides rules), or use **+ Add Unit** (opens the Add Serialized Unit modal pre-filled with that model), **Units / Bulk Stock**, and **Files & Acoustics** (supporting live `.wss-speaker.json` acoustic directivity & frequency-response plots).

![Add Equipment Model Dialog](images/add-model-modal.png)

![Model Detail and Editor View](images/model-detail.png)

## 3. All Assets (Serialized Units) & Unit Detail

The **Assets (Units)** view (`/assets`) is a sortable power table of every serialized unit with thumbnails, asset tags, serial numbers, humanized status badges, container/location breadcrumbs, **Select All**, batch status updates, and batch **Print Labels**.

![All Assets Table View](images/assets.png)

Click any unit (or scan its barcode / legacy Snipe-IT `/hardware/:id` URL in the persistent top header bar) to open `/u/:assetTag` — opening in a clean **Read-Only Asset View** separating stored operational status (`Status: Available`) from derived placement (`Current Placement (Derived)`), with an inline Code128 barcode, effective specifications (model defaults + highlighted `UNIT` overrides), mounted/attached child units, **+ Report Issue** (available to both `admin` and `crew`), unit photos, and a collapsible **Activity Timeline**. Click **Edit Unit** to modify metadata, weight override (`Inherit from model`), or typed per-unit spec overrides.

![Unit Detail and Editor View](images/unit-detail.png)

## 4. Bulk Stock, Containers & Labels, Kits & Taxonomy

- **Bulk & Consumables (`/bulk`):** Clickable model links, multi-pool model totals, humanized `Bulk` / `Consumable` badges, inline quantity `−1` / `+1`, add/set pools, and stock transfers between locations and containers.
- **Containers & Labels (`/containers`):** Hierarchical racks, road cases, and attached bags with clickable unit links, accurate child counts, expandable nested bulk contents, quick **Move** placement modal, and a configurable **Printable Code128 Labels** sheet (search/category filters, retired exclusion toggle, per-label checkboxes, and **Standard Grid**, **Avery 5160**, and **Thermal Roll** print layouts).
- **Kits (`/kits`):** Reusable gear templates with clickable model links, **Edit Kit** modal, confirmed deletion, and one-click event application.
- **Taxonomy (`/taxonomy`):** Full admin Create/Edit/Confirmed-Delete across **Categories**, **Manufacturers**, **Suppliers**, **Locations** (including **Merge & Delete** to migrate units and bulk pools cleanly), plus searchable **Signal Types** and **Connector Types** with a shared multi-select connector mating picker.

![Containers and Racks View](images/containers.png)

## 5. Events, Cable/RF Readiness & Pack/Return

The **Events** workspace (`/events`) manages `Gig`, `Loan`, and `Repair` events.

![Events List View](images/events.png)

Open any event (`/events/:id`) to view the full event date/time window, venue, client, contact, and crew notes, with **Edit Event**, **Import WSS** / **Export WSS** (`.wss-project.json`), **Pin Offline**, and a dedicated **Print Pack Sheet** layout:

- **Plan & Readiness:** Gear List with inline `−`/`+` quantities and kit application, live exact max-flow **Cable & RF Readiness** (showing requirement provenance, **Waive (House)** / **Clear Waiver**, and Quick-Add suggestions), **Availability & Conflicts** (with distinct `Overbooked`, `Unavailable`, and `Blocking Issue` badges and clickable links to overlapping events), and **Container Child Exclusions**.
- **Pack & Return:** Human-labeled lifecycle transitions (**Start Packing**, **Mark Packed**, **Load Out (On Site)**, **Mark Returned**, **Back to Planned**, admin-only **Cancel Event**), real `409` incomplete/unreturned confirmation dialogs before closing short packs, serialized barcode check-off + inline unit assignment, **Bulk & Consumable Items** packing/returning with source pool selection, and **Offline — Read-Only Venue Mode**.

![Event Plan and Readiness View](images/event-detail.png)

## 6. RF Overview, Maintenance Issues, Valuation, AI Enrichment & Settings

- **RF Overview (`/rf`):** Wireless transmitters, receivers, and IEMs grouped by friendly system family and band, with unmatched RX/TX warnings, clickable asset/model/event links, and repair/blocking-issue status badges.
- **Issues (`/issues`):** `Open / Resolved / All` filter, clickable unit/model links, **Affected Upcoming Events** column, and issue reporting/resolution.
- **Valuation (`/valuation`):** `admin`-only Insurance & Valuation totals (clearly noting bulk replacement fallback), category breakdown, missing-cost audit, and CSV/print export.
- **Enrichment (`/enrichment`):** `admin`-only AI Enrichment proposal review queue with 3-way stale check, friendly field labels, and per-field approval checkboxes (`Approve All` / `Approve Selected`).
- **Settings (`/settings`):** Light/Dark/System theme, unified **Measurement Units** (`Imperial (lb, ft)` / `Metric (kg, m)`), **Change Password** (both `admin` and `crew`), and scoped/expiring admin Bearer API tokens with one-click **Copy** and confirmed **Revoke**.

![Insurance and Valuation Dashboard](images/valuation.png)
