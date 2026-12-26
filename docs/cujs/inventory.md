<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# Inventory, Catalog, Cables, Assets & Containers

First-run bootstrap, sign-in, dashboard triage, category-aware catalog browsing, model onboarding & acoustic profiles, unified cables/snakes & bulk stock, barcode jump, serialized unit detail, and hierarchical containers/Code128 labels.

- **Back to index:** [CUJ Index](README.md)
- **Executable spec:** [`docs/scripts/cuj-inventory.ts`](../../docs/scripts/cuj-inventory.ts)
- **Coverage:** 6 journeys · 33 Retina screenshots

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
4. Filtering to **Lenses** swaps the spec columns to `Mount`, `Focal Length` (`50 mm` primes & `24–105 mm` zooms), `Aperture` (`f/1.4`, `f/4`, `f/3.5–5.6`), and `Filter / IS` (`77 mm · IS`); filtering to **Cameras** shows `Mount`, `Sensor` (`Full Frame · 30.4 MP`, `MFT · 8.3 MP`), `Video` (`4K · 60 fps`), and `Media` (`CF, SD`, `USB-C SSD`).
5. Switching to **Grid** mode displays catalog models as scannable equipment cards with unit/bulk totals, weights, and optical/video spec chips, and entering free text (`Everse`) in the top header bar filters the catalog live (`/catalog?q=Everse`).

![CUJ-2a Catalog Filtered to Mixers & Interfaces](images/cuj02-catalog-mixers.png)

![CUJ-2b Catalog Filtered to Cables](images/cuj02-catalog-cables.png)

![CUJ-2c Catalog with Applied Length Facet (30 ft)](images/cuj02-catalog-facet-applied.png)

![CUJ-2d Catalog Filtered to Lenses (Focal Length, Aperture & Filter/IS)](images/cuj02-catalog-lenses.png)

![CUJ-2e Catalog Filtered to Cameras (Sensor, Video & Media)](images/cuj02-catalog-cameras.png)

![CUJ-2f Catalog Grid View](images/cuj02-catalog-grid.png)

---

## CUJ-3 — Onboarding, Inspecting & Documenting a Model (`/models/:id`)

1. Clicking **+ Add Model** opens the streamlined creation modal with **Category → Tracking Mode** auto-sync, a live preview of category **Default Physical I/O Ports** (such as `1× Mic Out (XLR 3-pin Male)` on `Microphones`), a single-control searchable **Manufacturer** combobox, optional **Model Name** (auto-suggested from `<Manufacturer> <Part #>` such as `Shure BETA52A` or from inline cable details when `Cables` is selected), collapsible **Additional Details (Optional)** (Cost, Weight, Container, Notes) and **Initial Inventory (Optional)**, and **Save & Configure →** (`Shure Beta 52A Kick Mic` / `BETA52A` navigates directly into `/models/:id?tab=specs&edit=1`, where the `Microphones` category's default `1× Output · Mic Out · XLR 3-pin Male` port is pre-seeded and the collapsed-by-default **Physical I/O Ports** editor supports in-place row **Edit**, connector-first **Connector → Signal Types** token combobox with sensible per-connector defaults like `XLR / 1/4" Combo Jack` → Mic/Line + Instrument, and numbered channel banks like `In 5–8`).
2. Clicking **+ Add Unit** opens **Add Serialized Unit** with a live next-tag placeholder (`Auto (next: TMP-0001)`), **Quantity** batch creation (`1..50`), **Custom Name / Label** (`Beta 52A #1`), container-first **Parent Container** combobox, and collapsible **Purchase Details** (`B52-9001` created live, updating `Units (1)`, followed by opening and cancelling the `Archive / Delete` confirmation dialog so the unpriced Beta 52A remains for CUJ-11's Valuation audit).
3. Clicking any model opens a clean **Read-Only Overview** first (Model Summary, single Interconnect card, Event Readiness / Ports & Readiness—omitting hardware ports on cable models and auto-deriving cable capabilities from Interconnect—plus Manuals & Files) with unified **Edit Model** and modal-backed **+ Add Unit** actions in the hero header.
4. Clicking **Edit Model** on Overview switches into the editable metadata form with a single **Cancel / Save Changes** action bar, searchable `<sm-manufacturer-picker>`, and locked **Tracking Mode** whenever units, bulk pools, or kits reference the model (saved live).
5. Opening the **Units** tab lists serialized units (with inherited container/location paths) or bulk stock pools (with inline `−1`/`+1` and **+ Add / Adjust Stock Pool**).
6. Uploading a PDF manual (`everse-8-user-manual.pdf`), raster **Frequency Response** & **Polar Pattern** charts (with inline admin reclassification), a binary `.gll` file (`GLL Data (.gll)`), and a `.wss-speaker.json` profile on **Files & Acoustics** renders the attachments manager, inline **Acoustic Reference Charts** side-by-side preview card, and `<sm-model-acoustics-card>` (live `?view=speaker-card` iframe or Mode 2 `<sbus-speaker-acoustics-card>` fallback) without hijacking the model hero photo, applying acoustic specs directly to the model via **Apply Specs to Model**.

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

1. Hierarchical container tree starts collapsed by default with per-container disclosure toggles (`▸`/`▾`) and a top-level **Expand All** / **Collapse All** control that expand or collapse both child units and bulk pools together, auto-expanding matching containers during search, alongside clickable unit links, child/bulk count badges, humanized `Attached` / `Mounted` badges, and weight/value rollups.
2. Clicking **Move** on any unit opens the **Move Placement** modal displaying full tag + name (`Move 00003 · Everse 8 Bag #1`) with cycle-guarded `<sm-unit-picker>` supporting both containers and attachable units (`00003` moved live onto `00002` and verified).
3. Opening a container unit (`RF Rack A`) from `/containers` displays its unified **Contents / Children** sidebar powered by `getContainerNode` (listing both serialized child units like `00011` and positive-quantity bulk pools like `XLR Cable` `×4 Bulk` with rolled-up loaded weight), a contextual **← Back to Containers** button, and a **Manage Bulk →** handoff to `/bulk?holder=unit:<id>` pre-filtered to that container.
4. **Printable Code128 Labels** starts with **zero labels selected** by default when opened directly (preserving pre-selection from Assets batch Print Labels and across filter changes), renders uniform-height cards with custom unit subtitles, and supports **Standard Grid**, **Avery 5160** (verified full-page `@media print` 3×10 layout), and **Thermal Roll** print layouts.

![CUJ-6a Containers & Racks Tree with Expanded Contents (Units & Bulk)](images/cuj06-containers.png)

![CUJ-6b Container Move Placement Modal](images/cuj06-container-move-modal.png)

![CUJ-6c Container Unit Detail Showing Serialized Children & Bulk Contents](images/cuj06-container-unit-contents.png)

![CUJ-6d Configurable Code128 Label Sheet](images/cuj06-labels.png)

![CUJ-6e Avery 5160 Code128 Labels Print Layout (@media print)](images/cuj06-labels-avery5160-print.png)
