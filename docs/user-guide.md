# StageManifest User Guide

StageManifest is a self-hosted AV equipment inventory, event pack-list, and exact cable/RF readiness application built for live sound and production workflows.

## 1. Inventory Dashboard

Signing in lands on the **Inventory Dashboard** (`/`), summarizing total Assets, Models, Categories, Bulk Items, Active Events, and Open Issues alongside a sortable **Categories Overview** table and recent activity feed. Click any category row to drill straight into filtered Models or Assets.

![StageManifest Inventory Dashboard](images/dashboard.png)

## 2. Equipment Catalog & Model Editor

The **Catalog (Models)** view (`/catalog`) defaults to a sortable **Table view** with `40×40` model thumbnails, manufacturer/part number metadata, AV spec chips, stock counts, weight, and (for `admin` users) replacement cost — plus a one-click **Grid** toggle and audit filter pills (`Containers only`, `Missing weight`, `Missing cost`). Filtering to a category with a spec schema dynamically switches to **category-specific columns** (e.g. Preamps / Inputs / Outputs for Mixers, Pickup Pattern / 48V for Microphones, Signal / Interconnect / Length for Cables) and reveals faceted spec filters.

![StageManifest Catalog View](images/catalog.png)

Click **+ Add Model** to add a new model, or click any row to open the **Model Detail** page (`/models/:id`), which opens in a clean **Read-Only Overview** by default (summary metadata, structured AV specs, unified cable/snake interconnect diagram, readiness/ports summary, and attached manuals). Click **Edit Model** to switch into edit mode across **Overview**, **AV Specs & Readiness** (typed category fields, interconnect ends, physical I/O ports, custom attributes, and Needs/Provides rules), **Units / Bulk Stock**, and **Files & Acoustics**.

![Add Equipment Model Dialog](images/add-model-modal.png)

![Model Detail and Editor View](images/model-detail.png)

## 3. All Assets (Serialized Units) & Unit Detail

The **Assets (Units)** view (`/assets`) is a sortable power table of every serialized unit with thumbnails, asset tags, serial numbers, status badges, container/location breadcrumbs, and batch status actions.

![All Assets Table View](images/assets.png)

Click any unit (or scan its barcode in the persistent top header bar) to open `/u/:assetTag` — opening in a clean **Read-Only Asset View** with a live **"Where is it now?"** card, inline Code128 barcode, effective specifications (model defaults + highlighted unit overrides), mounted/attached child units, issues, and unit photos. Click **Edit Unit** to modify metadata or per-unit spec overrides.

![Unit Detail and Editor View](images/unit-detail.png)

## 4. Bulk Stock, Containers & Labels, Kits & Taxonomy

- **Bulk & Consumables (`/bulk`):** Adjust bulk cable and consumable pool quantities inline (`-1` / `+1`), add pools, or transfer stock between locations and containers.
- **Containers & Labels (`/containers`):** Hierarchical racks, road cases, and attached bags with recursive weight/value rollups plus a printable 1D Code128 SVG label sheet.
- **Kits (`/kits`):** Reusable gear templates applied to events in one click.
- **Taxonomy (`/taxonomy`):** Admin CRUD tabs for Categories (with inline spec-schema assignment), Manufacturers, Suppliers, Locations, plus user-extensible **Signal Types** and **Connector Types** (with clean and warning mating rules).

![Containers and Racks View](images/containers.png)

## 5. Events, Cable/RF Readiness & Pack/Return

The **Events** workspace (`/events`) manages `gig`, `loan`, and `repair` events.

![Events List View](images/events.png)

Open any event (`/events/:id`) for **Plan & Readiness** (live exact max-flow Cable & RF Readiness, sweep-line Conflicts, and WebSpeakerSim `.wss-project.json` export) and **Pack & Return** (`planned → packing ↔ packed → on_site → returned`, HID barcode check-offs, **Pin Offline** read-only venue mode, and **Print Pack Sheet**).

![Event Plan and Readiness View](images/event-detail.png)

## 6. RF Overview, Maintenance Issues, Valuation & AI Enrichment

- **RF Overview (`/rf`):** Wireless transmitters, receivers, and IEMs grouped by `(systemFamily, band)`.
- **Issues (`/issues`):** Track and resolve unit maintenance issues.
- **Valuation (`/valuation`):** `admin`-only Insurance & Valuation totals, category breakdown, missing-cost audit, and CSV/print export.
- **Enrichment (`/enrichment`):** `admin`-only AI Enrichment proposal review queue with 3-way stale check.
- **Settings (`/settings`):** Light/Dark/System theme, Imperial/Metric weights, and scoped Bearer API tokens.

![Insurance and Valuation Dashboard](images/valuation.png)
