# StageManifest User Guide

StageManifest is a self-hosted AV equipment inventory, event pack-list, and exact cable/RF readiness application built for live sound and production workflows.

## 1. Inventory Dashboard

Signing in lands on the **Inventory Dashboard** (`/`), summarizing total Assets, Models, Categories, Bulk Items, Active Events, and Open Issues alongside a keyboard-accessible sortable **Categories Overview** table (with humanized spec schema badges), **Upcoming Events** (formatted in the configured `INSTANCE_TIMEZONE`), and **Recent Activity** (including status transitions and bulk stock write-offs). Click any category row to drill straight into filtered Models or Assets.

On phones and narrow tablets (`<= 820px`), the left sidebar collapses into a compact sticky topbar with a **☰ Menu** button that opens a native slide-over navigation drawer, keeping the barcode scanner and content full-width.

![StageManifest Inventory Dashboard](images/dashboard.png)

## 2. Equipment Catalog & Model Editor

The **Catalog (Models)** view (`/catalog`) defaults to a sortable **Table view** with `40×40` model thumbnails, manufacturer/part number metadata, humanized AV spec chips (`Main / FOH`, `Mic Receiver`, `25 ft`), stock counts, weight, and (for `admin` users) replacement cost — plus a one-click **Grid** toggle and audit filter pills (`Containers only`, `Missing weight`, `Missing cost`). Filtering to a category hides the redundant Category column, dynamically switches to **category-specific columns** (e.g. Preamps / Inputs / Outputs / USB for Mixers, Pickup Pattern / 48V for Microphones, Signal / Interconnect for Cables), and reveals faceted spec filters (including **Signal**, **Connector**, and **Length** facets directly on structured cable/snake interconnects).

![StageManifest Catalog View](images/catalog.png)

Click **+ Add Model** to add a new model with a single-control searchable **Manufacturer** picker, automatic **Category → Tracking Mode** defaults, **Container / Rack / Case**, **Notes**, optional **Initial Inventory**, and **Save & Configure →** (which opens the new model directly in spec edit mode) or **Save & Stay**.

![Add Equipment Model Dialog](images/add-model-modal.png)

Click any row to open the **Model Detail** page (`/models/:id`), which opens in a clean **Read-Only Overview** by default (summary metadata, unified cable/snake interconnect diagram, structured AV specs, readiness/ports summary, and attached manuals). Click **Edit Model** to switch into edit mode (protected by a dirty-state unsaved-changes guard and locked **Tracking Mode** once inventory references the model) across **Overview** and **AV Specs & Readiness** (typed category fields, single-unit Interconnect editor with `Coiled cable` flag and grouped Signal Type chips, physical I/O ports, custom attributes, and Needs/Provides rules), or use **Units / Bulk Stock** (with inline **+ Add Unit** / **+ Add Stock Pool**) and **Files & Acoustics** (showing uploaded manuals above the fold alongside labeled `.wss-speaker.json` frequency-response and horizontal/vertical polar directivity plots).

![Model Detail and Editor View](images/model-detail.png)

Click **+ Add Unit** from Catalog, Assets, or Model Detail to onboard one unit or a batch (`1–50`) with a live auto-tag preview (`Auto (next: 00021)`), custom label/prefix, container-first **Parent Container** picker, and collapsible **Purchase Details**.

![Add Serialized Unit Dialog](images/add-unit-modal.png)

## 3. All Assets (Serialized Units) & Unit Detail

The **Assets (Units)** view (`/assets`) is a sortable power table of every serialized unit with thumbnails, asset tags, serial numbers, humanized status badges, container/location breadcrumbs (`Attached`, `Mounted`), **Select All**, batch status updates, and batch **Print Labels**.

![All Assets Table View](images/assets.png)

Click any unit (or scan its barcode / type free text to search Catalog in the persistent top header bar) to open `/u/:assetTag` — opening in a clean **Read-Only Asset View** separating stored operational status (`Status: Available`) from derived placement (`Current Placement (Derived)`), with an inline Code128 barcode, humanized effective specifications (model defaults + highlighted `UNIT` overrides), mounted/attached child units, **+ Report Issue** (available to both `admin` and `crew`), unit photos, and a collapsible **Activity Timeline**. Click **Edit Unit** to modify metadata (using single-control searchable pickers for Location, Parent Container, and Supplier), weight override (`Inherit from model`), or typed per-unit spec overrides.

![Unit Detail and Editor View](images/unit-detail.png)

## 4. Bulk Stock, Containers & Labels, Kits & Taxonomy

- **Bulk & Consumables (`/bulk`):** Clickable model links, multi-pool model totals, humanized `Bulk` / `Consumable` badges, inline quantity `−1` / `+1`, segmented `Storage Location` | `Inside Container` **Add / Set Stock Pool** modal, and **Transfer Bulk Stock** modal with source summary banner.
- **Containers & Labels (`/containers`):** Hierarchical racks, road cases, and attached bags with clickable unit links, accurate child counts, expandable nested bulk contents, quick **Move** placement modal (showing full asset tags and names), and a configurable **Printable Code128 Labels** sheet (starting with zero labels selected by default unless launched from Assets batch Print Labels, printing custom unit subtitles on uniform-height cards across **Standard Grid**, **Avery 5160**, and **Thermal Roll** print layouts).
- **Kits (`/kits`):** Reusable gear templates with clickable model links, pinned-unit badges (`Pin: 00005`), item notes, **Edit Kit** modal (preserving/editing pins and notes), confirmed deletion, and one-click event application.
- **Taxonomy (`/taxonomy`):** Full admin Create/Edit/Confirmed-Delete across **Categories**, **Manufacturers**, **Suppliers**, hierarchical **Locations** (`↳` child indentation + **Merge & Delete** to migrate units and bulk pools cleanly), plus searchable **Signal Types** and **Connector Types** with a single-control multi-select connector mating picker and family suggestions.

![Containers and Racks View](images/containers.png)

## 5. Events, Cable/RF Readiness & Pack/Return

The **Events** workspace (`/events`) manages `Gig`, `Loan`, and `Repair` events grouped into **Upcoming & Active** and **Past & Closed**, showing full `Start – End` windows and highlighting overlapping active events (`Overlaps: …`).

![Events List View](images/events.png)

Open any event (`/events/:id`) to view the full event date/time window, venue, client, contact, and crew notes, with **Edit Event**, **Import WSS** / **Export WSS** (`.wss-project.json`), **Pin Offline**, and a dedicated **Print Pack Sheet** layout:

- **Plan & Readiness:** Gear List with inline `−`/`+` quantities, empty-default **Apply Kit** selector, and expandable inline container child disclosures (`Contains N units`); live exact max-flow **Cable & RF Readiness** (`N needed · N waived (house)` + **Waive (House)** / **Clear Waiver** + Quick-Add suggestions); **Availability & Conflicts** (distinct `Overbooked`, `Shortage`, `Unavailable`, and `Blocking Issue` badges with clickable links to overlapping events); and **Container Children & Exclusions** (with parent container and issue badges).
- **Pack & Return:** Expanded container preview in `Planned` state; human-labeled lifecycle transitions (**Start Packing**, **Mark Packed**, **Load Out (On Site)**, **Mark Returned**, admin-only **Back to Planned** with snapshot-discard confirmation, and admin-only **Cancel Event**); visually nested container children (`↳`); inline `Needs Repair` / `Blocking Issue` warnings with server-enforced `409` override confirmation dialogs before packing broken, conflicted, or unplanned units; real `409` incomplete/unreturned confirmation dialogs (enumerating unassigned serialized models on pack, ignoring never-packed units on return, and offering explicit **Mark unreturned serialized units as Missing** + **Deduct unreturned bulk items from stock** write-off checkboxes alongside automatic consumable decrement); provenance-labeled **Bulk & Consumable Items** (`In <tag> · <container>` vs `Loose / Manual`); and **Offline — Read-Only Venue Mode**.

![Event Plan and Readiness View](images/event-detail.png)

![Event Active Pack Mode](images/event-pack.png)

## 6. RF Overview, Maintenance Issues, Valuation, AI Enrichment & Settings

- **RF Overview (`/rf`):** Wireless transmitters, receivers, and IEMs grouped by friendly system family and band, with unmatched RX/TX warnings, clickable asset/model/event links, and repair/blocking-issue status badges.
- **Issues (`/issues`):** `Open / Resolved / All` filter, clickable unit/model links, **Affected Upcoming Events** column, and issue reporting/resolution.
- **Valuation (`/valuation`):** `admin`-only Insurance & Valuation totals (clearly noting bulk replacement fallback), category breakdown, clickable **Missing Cost Audit →** card (`/catalog?missingCost=1`), and CSV/print export.
- **Enrichment (`/enrichment`):** `admin`-only AI Enrichment proposal review queue with 3-way stale check, friendly field labels, formatted/resolved connector values, and per-field approval checkboxes (`Approve All` / `Approve Selected (N of M)`).
- **Settings (`/settings`):** Light/Dark/System theme, unified **Measurement Units** (`Imperial (lb, ft)` / `Metric (kg, m)`), **Change Password** (both `admin` and `crew`), and scoped/expiring admin Bearer API tokens with humanized scope pills, **Full Admin** caution banner, one-click **Copy**, and confirmed **Revoke**.

![Insurance and Valuation Dashboard](images/valuation.png)
