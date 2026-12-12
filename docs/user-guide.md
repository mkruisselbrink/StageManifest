# StageManifest User Guide

StageManifest is a self-hosted AV equipment inventory, event pack-list, and exact cable/RF readiness application built for live sound and production workflows.

## 1. Inventory Dashboard

Signing in lands on the **Inventory Dashboard** (`/`), summarizing total **Assets (Units)**, **Models**, **Categories**, **Bulk & Consumables**, **Active Events**, and **Open Issues** alongside a keyboard-accessible sortable **Categories Overview** table (with humanized spec schema badges), **Upcoming Events** (formatted in the configured `INSTANCE_TIMEZONE`), and **Recent Activity** (including status transitions and bulk stock write-offs). Click any category row to drill straight into filtered Models or Assets.

On phones and narrow tablets (`<= 820px`), the left sidebar collapses into a compact 1-row sticky topbar (`☰ Menu`, `StageManifest`, and an expandable `🔍` Search/Scan toggle) with user identity and **Sign out** inside the native slide-over navigation drawer.

![StageManifest Inventory Dashboard](images/dashboard.png)

## 2. Equipment Catalog & Model Editor

The **Catalog (Models)** view (`/catalog`) defaults to a sortable **Table view** with `40×40` model thumbnails, manufacturer/part number metadata, humanized AV spec chips (`Main / FOH`, `Mic Receiver`, `25 ft`), stock counts, weight, and (for `admin` users) replacement cost — plus a one-click **Grid** toggle and audit filter pills (`Containers only`, `Missing weight`, `Missing cost`). Filtering to a category hides the redundant Category column, dynamically switches to **category-specific columns** (e.g. Preamps / Inputs / Outputs / USB for Mixers, Pickup Pattern / 48V for Microphones, Signal / Interconnect for Cables), and reveals faceted spec filters (including **Signal**, **Connector**, and **Length** facets directly on structured cable/snake interconnects).

![StageManifest Catalog View](images/catalog.png)

Click **+ Add Model** to add a new model with automatic **Category → Tracking Mode** defaults, a live preview of any **Default Physical I/O Ports** inherited from the selected category, a single-control searchable **Manufacturer** picker, optional **Model Name** (auto-generated from `<Manufacturer> <Part #>` whenever both are provided, or from cable details when **Category** is `Cables`), collapsible **Additional Details** (Replacement Cost, Weight, Container/Rack/Case, Notes), and optional **Initial Inventory**. When **Category** is `Cables`, the inline **Cable / Interconnect Details** editor appears right inside the modal with a connector-first flow (picking End A auto-mirrors End B and fills sensible default signal types in a compact token combobox) and automatic type-first naming (e.g. `HDMI Cable 10 ft` or `Mogami XLR Cable 25 ft`).

![Add Equipment Model Dialog](images/add-model-modal.png)

Click any row to open the **Model Detail** page (`/models/:id`), which opens in a clean **Read-Only Overview** by default (summary metadata, unified cable/snake interconnect diagram, structured AV specs, ports/readiness summary—automatically hiding redundant hardware ports on cables while surfacing auto-derived interconnect supplies—and attached manuals) with **Edit Model** and **+ Add Unit** in the header bar. Click **Edit Model** to switch into edit mode (protected by a dirty-state unsaved-changes guard and locked **Tracking Mode** once inventory references the model) across **Overview** and **AV Specs & Readiness** (typed category fields, connector-first Interconnect editor with smart opposite-end gender mirroring, sensible default signal sets in a compact single-row **Signal Types** token combobox alongside the single-unit length input and `Coiled cable` flag, auto-derived cable readiness badges, collapsed-by-default **Physical I/O Ports** with in-place row **Edit**, connector-first **Connector → Signal Types** token combobox, and numbered channel banks like `In 5–8` on non-cable gear, custom attributes, and optional **Pack Readiness Rules** tucked behind a collapsible override disclosure on cables), or use **Units / Bulk Stock** (listing serialized units with inherited locations, or bulk pools with inline `−1`/`+1` and **+ Add / Adjust Stock Pool**) and **Files & Acoustics** (showing uploaded manuals above the fold alongside labeled `.wss-speaker.json` frequency-response and horizontal/vertical polar directivity plots).

![Model Detail and Editor View](images/model-detail.png)

Click **+ Add Unit** from Catalog, Assets, or Model Detail to onboard one unit or a batch (`1–50`) with a live auto-tag preview (`Auto (next: 00021)`), custom label/prefix, container-first **Parent Container** picker, and collapsible **Purchase Details**.

![Add Serialized Unit Dialog](images/add-unit-modal.png)

## 3. All Assets (Serialized Units) & Unit Detail

The **Assets (Units)** view (`/assets`) is a sortable power table of every serialized unit with thumbnails, asset tags, serial numbers, humanized status badges, container/location breadcrumbs (`Attached`, `Mounted`), **Select All**, batch status updates, and batch **Print Labels**.

![All Assets Table View](images/assets.png)

Click any unit (or scan its barcode / type free text to search Catalog in the persistent top header bar) to open `/u/:assetTag` — opening in a clean **Read-Only Asset View** separating stored operational status (`Available`, `Needs Repair`, `Missing`) from **Current Location** (active event, container chain, and home location), with an inline Code128 barcode, humanized effective specifications (model defaults + highlighted `unit` overrides), mounted/attached child units, **+ Report Issue** & inline **Resolve** (with resolution notes and opt-in unit recovery), unit photos, and a collapsible **Activity Timeline**. Click **Edit Unit** to modify metadata (disabling inherited Home Location while nested, with cycle-guarded Parent Container and Supplier pickers), weight override (`Inherit from model`), or typed per-unit spec overrides with inherited model hints. For `crew` users, financial fields (`Purchase Cost`, `Order #`, `Purchase Date`) and `receipt` attachments are hidden and blocked by the server.

![Unit Detail and Editor View](images/unit-detail.png)

## 4. Bulk Stock, Containers & Labels, Kits & Taxonomy

- **Bulk & Consumables (`/bulk`):** Clickable model links, multi-pool model totals, humanized `Bulk` / `Consumable` badges, inline direct quantity editing plus `−1` / `+1`, **Add / Adjust Stock Pool** modal (live detection of existing pools with **Add (`+`)** vs **Set exact (`=`)** toggle and live quantity preview), and validated **Transfer Stock** modal with source summary banner.
- **Containers & Labels (`/containers`):** Hierarchical racks, road cases, and attached bags with clickable unit links, health & missing-weight badges, accurate child counts, expandable nested bulk contents, quick **Move** placement modal (cycle-guarded picker supporting both containers and attachable units), and a configurable **Printable Code128 Labels** sheet (starting with zero labels selected by default unless launched from Assets batch Print Labels, retaining selection across filter changes, and supporting **Standard Grid**, **Avery 5160**, and **Thermal Roll** `@media print` layouts).
- **Kits (`/kits`):** Reusable gear templates with clickable model links, clickable pinned-unit chips (`Pin: 00005`), item notes, **Edit Gear Kit** modal (preserving/editing pins with searchable unit picker and notes), and confirmed deletion (apply saved kits to any event from `/events/:id` → **Plan & Readiness** → **Apply Kit**).
- **Taxonomy (`/taxonomy`):** Full admin Create/Edit/Confirmed-Delete across **Categories** (including editable **Default Physical I/O Ports** that automatically pre-populate onto newly created models in that category without altering existing models, plus an **Apply to N models with no ports** backfill action for unported existing models), **Manufacturers**, **Suppliers**, hierarchical **Locations** (`Parent Location` picker, `↳` child indentation, and **Merge & Delete** migrating units, bulk pools, and sub-locations cleanly), plus searchable **Signal Types** and **Connector Types** with a single-control multi-select connector mating picker and family suggestions.

![Containers and Racks View](images/containers.png)

## 5. Events, Cable/RF Readiness & Pack/Return

The **Events** workspace (`/events`) manages `Gig`, `Loan`, and `Repair` events grouped into **Upcoming & Active** and **Past & Closed**, showing full `Start – End` windows and highlighting overlapping active events (`Overlaps: …`).

![Events List View](images/events.png)

Open any event (`/events/:id`) to view the full event date/time window (in the configured `INSTANCE_TIMEZONE` with timezone abbreviation), venue, client, contact, and crew notes, with **Edit Event** (switching to notes-only **Edit Notes** once an event is `Returned` or `Cancelled`), **Import WSS** / **Export WSS** (`.wss-project.json`), **Pin Offline**, and a dedicated 3-section **Print Pack Sheet** layout:

- **Plan & Readiness:** Gear List with inline `−`/`+` quantities, inline line notes, specific unit pinning (`+ Pin unit`), searchable **Apply Kit** picker, and unified inline container child disclosures (`Contains N units + M bulk pools`, showing child health alerts and per-event **Exclude** / **Restore** toggles); live exact max-flow **Cable & RF Readiness** (`N needed · N waived (house)` + **Waive (House)** / **Clear Waiver** + Quick-Add suggestions, plus **Two-Tier Cable Readiness** handoff displaying a linked **Length-Verified in Patch List** banner whenever Patch List cable/trunk runs supersede raw count-based cable requirements so cables are never double-counted); and **Availability & Conflicts** (distinct `Overbooked`, `Shortage`, `Unavailable`, and `Blocking Issue` badges with clickable links to overlapping events).
- **Patch List:** Structured **Input & Output Patch Lists** for single-act gigs, multi-act bills, and shared-base **Festival Patches**:
  - **Named Multi-Hop Patch Devices:** Place named mixers, digital stageboxes, subsnakes, and CAT-boxes/tails (or quick-add them in one click from the Event Pack List) and chain them upstream (`SL Subsnake → DX168 Stagebox [100 ft trunk] → FOH SQ-5`) so every channel automatically resolves its complete multi-hop signal path.
  - **Hybrid Inline Patching & Stereo Pair Helper:** Edit core input (`Ch`, `Source`, `Mic / DI` with smart 48V auto-defaults, `48V`, `Stand / Mount` using the unified `STAND_TYPES` vocabulary shared with `Stands` catalog models, `Stage / Signal Chain`, `Length`, `Notes`) and output (`Out`, `Bus / Mix`, `Console Out`, `Return Chain`, `Destination`) columns inline; click **+ Add Stereo Pair** to create adjacent `L` / `R` rows with a structured **Shared Stand** link (`↳ Shared w/ Ch N`) that counts **0** extra stands and survives renumbering/cloning; open **Details** on any row to set `Ours / Artist / Venue` ownership, `Reusable / Shared House / Dedicated Pre-Wired` changeover mode, free-form stand/rigging notes (`K&M Stereo Bar`, `Triad-Orbit O2X`), explicit cable overrides, or custom per-channel multi-hop overrides.
  - **Multi-Act / Festival Base & Changeover Matrix:** Optionally enable a live-linked **Festival House Base** layer whose locked channels inherit into every act with per-act **Override**, **Unused**, **Revert**, guest channels, **Clone Act**, and a side-by-side **Festival Changeover Matrix** highlighting swaps, guest additions, and unused slots.
  - **Live Hardware Validation, Cross-Act Peak Rollup & Print Sheet:** Collapsible diagnostics flag duplicate mixer/hop channels, upstream cycles, mixer/subsnake capacity overflows, send-only return mismatches, ribbon 48V errors, missing 48V, connector mismatches, invalid shared stands, and cable length shortfalls. **Rollup & Sync** computes peak event-wide gear, stands, and length-matched cables (`devices + shared_house + sum(dedicated) + max(reusable)`) with checkbox preview sync into the Pack List (`Planned` / `Packing`), while Patch List edits remain open for `admin` soundcheck tweaks through `On Site` and read-only **Print Patch Sheet** + pinned **Offline Venue Mode** remain available to `crew`.
- **Pack & Return:** Expanded container preview in `Planned` state; human-labeled lifecycle transitions (**Start Packing**, **Mark Packed**, **Load Out (On Site)**, **Mark Returned**, admin-only **Back to Planned** with snapshot-discard confirmation, and confirmed admin-only **Cancel Event**); visually nested container children (`↳`), individual `Pack`/`Return` plus **`Pack + Contents`** / **`Return + Contents`** batch shortcuts, green completed states, `Unassign`, `Remaining only` filter, and phase-specific barcode scanner; inline `Needs Repair` / `Blocking Issue` warnings with server-enforced `409` override confirmation dialogs before packing broken, conflicted, or unplanned units; real `409` incomplete/unreturned confirmation dialogs (enumerating unassigned serialized models on pack, ignoring never-packed units on return, and offering admin-only **Mark unreturned serialized units as Missing** + **Deduct unreturned bulk items from stock** write-off checkboxes alongside automatic consumable decrement); provenance-labeled **Bulk & Consumable Items** (`In <tag> · <container>` vs `Loose / Manual`, capped to available stock); and **Offline — Read-Only Venue Mode**.

![Event Plan and Readiness View](images/event-detail.png)

![Event Active Pack Mode](images/event-pack.png)

![Event Patch List Workspace](cujs/images/cuj13-patch-single.png)

![Festival Changeover Matrix](cujs/images/cuj13-patch-festival-matrix.png)

## 6. RF Overview, Maintenance Issues, Valuation, AI Enrichment & Settings

- **RF Overview (`/rf`):** Wireless transmitters, receivers, and IEMs grouped by friendly system family and band, with unmatched RX/TX warnings, clickable asset/model/event links, and repair/blocking-issue status badges.
- **Issues (`/issues`):** Defaults to **Open** (`Open / Resolved / All`), clickable unit/model links, **Affected Upcoming Events** column, **Resolve Issue** modal (optional resolution notes + pre-checked **Also mark unit Available** when resolving the last blocking issue on a `Needs Repair` unit), and **Reopen**.
- **Valuation (`/valuation`):** `admin`-only Insurance & Valuation totals (clearly noting bulk replacement fallback), right-aligned category breakdown with a **Total** row, inline **Missing Cost Audit** table listing every unpriced unit/model with clickable links matching the KPI count 100% (plus a link to `/catalog?missingCost=1`), and CSV/print export.
- **Enrichment (`/enrichment`):** `admin`-only AI Enrichment proposal review queue with 3-way stale check, Select-All checkbox, friendly field labels (derived directly from the AV spec schemas), stacked port-bank diffs, human weight/cost and resolved connector formatting, staged **Proposed Attachments** (manuals, datasheets, photos with inline thumbnail previews, `.wss-speaker.json`, and other files with admin-only **Preview ↗** links, source URLs, and per-file checkboxes), confirmed `Reject` (automatically cleaning up rejected blobs), and selective approval (`Approve All` / `Approve Selected (N of M)`). Agents connect via `@stagemanifest/mcp` using only `catalog:read,catalog:enrich` (`get_catalog_taxonomy`, `search_models`, `get_model`, `propose_model_enrichment`, and `propose_model_attachment`) so no AI upload reaches a live model without human approval.
- **Settings (`/settings`):** Persisted Light/Dark/System theme and unified **Measurement Units** (`Imperial (lb, ft)` / `Metric (kg, m)`), **Change Password** (both `admin` and `crew`), and scoped/expiring admin Bearer API tokens with humanized scope pills, **Full Admin** caution banner, `Expired` status badges, one-click **Copy** / **Dismiss**, and confirmed **Revoke**.

![Insurance and Valuation Dashboard](images/valuation.png)
