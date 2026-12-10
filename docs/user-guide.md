# StageManifest User Guide

StageManifest is a self-hosted AV equipment inventory, event pack-list, and exact cable/RF readiness application built for live sound and production workflows.

## 1. Equipment Catalog & Faceted Spec Browser

The **Catalog** view lists every equipment model alongside its category, tracking mode (`serialized`, `bulk`, or `consumable`), stock count, weight, and (for `admin` users) replacement cost.

![StageManifest Catalog View](images/catalog.png)

- Use the **barcode / asset tag bar** at the top with any USB/Bluetooth HID keyboard-wedge scanner or type an asset tag (e.g. `00001`) and press **Enter** to jump directly to a unit's model.
- Filter by keyword, category, manufacturer, or tracking mode.
- Click any model row to inspect its serialized units, attachments, and `.wss-speaker.json` acoustic profile plots.
- Click **+ Add Model** or **+ Add Unit** to add new gear (asset tags auto-increment sequentially when left blank).

![Add Equipment Model Dialog](images/add-model-modal.png)

## 2. Containers, Racks & Printable Code128 Labels

Open **Containers & Labels** to view hierarchical racks, road cases, and attached bags with recursive unit counts, bulk cargo counts, weight rollups, and insurance value rollups.

![Containers and Racks View](images/containers.png)

- Click **Printable Code128 Labels** to generate a print-ready 1D Code128 SVG label sheet for your serialized units, then click **Print Labels** (`window.print()`).

## 3. Reusable Gear Kits

Use **Kits** to bundle frequently used models (e.g. a _Small PA Package_ or _Vocal Mic Pack_) and apply them to any event in one click.

## 4. Events, Cable/RF Readiness & Pack/Return

The **Events** workspace manages `gig`, `loan`, and `repair` events.

![Events List View](images/events.png)

Open any event to access two tabs:

1. **Plan & Readiness**:
   - Add individual models or apply a saved **Kit**.
   - Review the live **Cable & RF Readiness** report powered by an exact Edmonds-Karp bipartite solver (covering XLR, Speakon, powerCON, CAT stagebox pairs, and wireless mic/IEM band matching).
   - Review **Availability & Conflicts** (sweep-line double-booking checks, overdue return alerts, blocking unit issues, and loose-bulk trunk warnings).
   - Export event speakers directly to a **WebSpeakerSim** `.wss-project.json` bundle via **Export WSS**.

![Event Plan and Readiness View](images/event-detail.png)

2. **Pack & Return**:
   - Advance the event through `planned → packing ↔ packed → on_site → returned`.
   - Scan unit barcodes or click **Pack** / **Return** check-offs within the active status window.
   - Click **Pin Offline** to cache a cost-free read-only venue bundle (plus manuals/photos) in IndexedDB and Cache Storage for venues without Wi-Fi.
   - Click **Print Pack Sheet** for a clean single-page `@media print` load-out sheet.

## 5. RF Overview, Maintenance Issues, Valuation & AI Enrichment

- **RF Overview**: Groups wireless transmitters, receivers, and IEMs by `(systemFamily, band)` and shows upcoming event assignments.
- **Issues**: Track `info`, `warning`, and `blocking` unit issues (blocking issues automatically flag units as `needs_repair`).
- **Valuation** (`admin` only): Exact integer-cent purchase cost and replacement value rollups by category, missing-cost audit, and CSV/print export.
- **Enrichment** (`admin` only): Review AI-proposed model specs submitted via `@stagemanifest/mcp` with 3-way stale detection and per-key approval.
- **Settings**: Switch theme (`system`, `light`, `dark`), toggle Imperial/Metric weight units, and mint/revoke scoped Bearer API tokens.

![Insurance and Valuation Dashboard](images/valuation.png)
