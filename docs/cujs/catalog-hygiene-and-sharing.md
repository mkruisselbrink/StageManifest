<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# Catalog Hygiene, Stand Types, Enrichment, Sharing & RF Overlaps

User-editable Stand & Mount Types taxonomy, transactional Model Merge, targeted Bulk Edit for Assets & Catalog, Unit-Level & Batch AI Enrichment, Shareable & Revocable Read-Only Links, typed AV specs & Spec Hygiene cleanup, numeric RF MHz overlap warnings, and empty bulk pool / model permanent deletion.

- **Back to index:** [CUJ Index](README.md)
- **Executable spec:** [`docs/scripts/cuj-catalog-hygiene-and-sharing.ts`](../../docs/scripts/cuj-catalog-hygiene-and-sharing.ts)
- **Coverage:** 9 journeys · 25 Retina screenshots

---

## CUJ-15 — User-Editable Stand & Mount Types Taxonomy (`/taxonomy` → `/models/:id` (Stand Specs))

1. **Manage Stand & Mount Types (`/taxonomy`):** Open **Taxonomy & Directory** → **Stand Types** confirming all 10 built-in stand/mount types (`Tall Boom` 5 ft, `Extra-Tall / Light Stand` 10 ft, `Catalog Only` speaker/utility mounts, etc.); create a custom `Overhead Choir Boom` (`12 ft` default elevation, `Show in Patch List` enabled, note `Counterweighted 12ft boom`) and confirm its `Custom` badge and `Patch List & Catalog` scope pill.
2. **Immediate Propagation to Catalog Stand Specs (`/models/:id`):** Open `K&M 210/9 Tall Boom Stand` → **Specs & Ports** → **Edit Specs & Ports** and confirm `Overhead Choir Boom` appears immediately in the dynamic **Stand Type** selector.

![CUJ-15 Stand & Mount Types Taxonomy with Custom Overhead Choir Boom](images/cuj15-taxonomy-stands.png)

---

## CUJ-16 — Transactional Model Merge (`/models/:id` → `Merge…`)

1. **Impact Preview & Blank Spec Fill:** Open a duplicate serialized model (`Shure SM58 (Duplicate Import)`), click **Merge…**, select `Shure SM58` in the searchable `<sm-model-picker>`, and verify the live Impact Preview (units, bulk pools, kits, events, attachments, AI proposals) plus the **Fill blank target fields from source model** checklist.
2. **Atomic Execution & Redirect:** Click **Merge & Delete Source**; verify all units, references, and blank target metadata move atomically to `Shure SM58`, the source model is deleted, and the app navigates directly to the surviving target model.

![CUJ-16 Transactional Model Merge Modal with Live Impact Preview](images/cuj16-model-merge.png)

---

## CUJ-17 — Targeted Bulk Edit (`/assets` & `/catalog`)

1. **All Assets Bulk Edit (`/assets`):** Multi-select serialized units in the All Assets table, click **Bulk Edit…** in the action bar, set wireless **RF Band** / **RF Range (MHz)** spec overrides and an appended shop note, and apply atomically across all selected units.
2. **Catalog Bulk Edit (`/catalog`):** Multi-select catalog models in the Equipment Catalog table, click **Bulk Edit…**, and batch-update Category/Manufacturer or **Apply Category Default I/O Ports** to unported models.

![CUJ-17a All Assets Targeted Bulk Edit Modal (Status, RF Spec Overrides & Notes)](images/cuj17-assets-bulk-edit.png)

![CUJ-17b Equipment Catalog Targeted Bulk Edit Modal (Category, Manufacturer & Default Ports)](images/cuj17-catalog-bulk-edit.png)

---

## CUJ-18 — Unit-Level & Batch AI Enrichment (`/enrichment` → `Units` & Batch Review)

1. **Units Tab & Per-Field Diff Cards:** Open **AI Enrichment Review Queue** (`/enrichment`), switch to the **Units (2)** tab confirming unit-level diff cards with asset tags, model names, per-field `Serial Number`, `RF Band`, `RF Range (MHz)`, `Notes`, and custom spec override checkboxes.
2. **Batch Review Bar:** Check **Select all visible** to surface **Approve Selected (2)** and **Reject Selected (2)**, execute **Approve Selected (2)**, and verify both non-stale proposals apply cleanly and clear the queue.

![CUJ-18 Unit-Level AI Enrichment Review Queue & Batch Approval Bar](images/cuj18-enrichment-units.png)

---

## CUJ-19 — Shareable & Revocable Read-Only Links (`/events/:id` → `/share/:token` → `/settings`)

1. **Create Single-Act Share Link:** From `Summer Park Festival`, click **Share Link**, label it `Summer Park — Headliner Advancing`, scope it to the single Headliner act (excluding other acts), check **Event Pack List** and **Include Internal Notes** (unchecked/redacted by default) so patch notes and planned gear display in the shared packet, and click **Create & Copy Link**.
2. **Unauthenticated Public Read-Only View (`/share/:token`):** Open the generated link in a fresh unauthenticated browser context confirming the branded read-only header, zero sidebar/admin chrome, single-act embedded Stage Plot SVG (`<img src="blob:...">`) with **Export SVG**, Print B&amp;W / Color toggle, AC Power Schedule, Patch List, Event Pack List, and `Cache-Control: no-store`.
3. **Usage Audit & Instant Revoke (`/settings`):** Open **Settings → Shareable Read-Only Links**, verify `Views: 1`, expand **Access Log** confirming the `Human` visit entry, click **Revoke**, and confirm status flips to `Revoked` (returning `410 Gone` immediately).

![CUJ-19a Create Shareable Read-Only Link Modal](images/cuj19-share-modal.png)

![CUJ-19b Public Unauthenticated Single-Act Event Advancing Share View](images/cuj19-share-public-event.png)

![CUJ-19c Public Share View — Single-Act AC Power Circuit Schedule](images/cuj19-share-public-power.png)

![CUJ-19d Public Share View — Single-Act Input & Output Patch List](images/cuj19-share-public-patch.png)

![CUJ-19e Public Share View — Event Pack List](images/cuj19-share-public-pack.png)

![CUJ-19f Mobile (390×844) Public Unauthenticated Share View (Stage Plot)](images/cuj19-share-public-mobile.png)

![CUJ-19g Mobile (390×844) Public Unauthenticated Share View (AC Power Schedule)](images/cuj19-share-public-mobile-power.png)

![CUJ-19h Mobile (390×844) Public Unauthenticated Share View (Patch List)](images/cuj19-share-public-mobile-patch.png)

![CUJ-19i Settings Shareable Read-Only Links Audit Table & Access Log](images/cuj19-share-settings.png)

![CUJ-19j Revoked Share Link Public Error Screen (410 Gone)](images/cuj19-share-revoked.png)

![CUJ-19k Expired Share Link Public Error Screen (410 Gone)](images/cuj19-share-expired.png)

---

## CUJ-20 — Typed AV Specs, Hygiene Cleanup & Metadata Enrichment (`/models/:id`, `/enrichment`)

1. **Non-Blocking Spec & Port Hygiene Warnings (`/models/:id`):** Open a migrated microphone model (`MKE 2 Gold (Legacy Import)`) carrying a stale non-schema key (`monoInputs`) and a `Lavalier` vs. `xlr-3m` default-port mismatch; confirm the **Spec & Port Hygiene Warnings (2)** banner renders with one-click **Move unknown keys to Custom** and **Remove stale keys** actions, and verify **Power & Physical Traits** (`Power Draw (W): 2`) alongside the typed `Structured AV Specs` card. Clicking **Move unknown keys to Custom** clears the `monoInputs` warning live.
2. **Metadata Cleanup, Key Deletion & Attachment Reclassification (`/enrichment`):** Review a staged model cleanup proposal renaming the model (`Sennheiser MKE 2 Gold Lavalier`), populating `Model / Part Number` (`MKE 2-EW Gold`), updating typed acoustic fields (`Freq Min`/`Freq Max`, `Mic Type`, `Pickup Pattern`), swapping the port to `LEMO 3-pin Plug (Male)`, proposing explicit deletion (`Remove key` red-strikethrough badge) of `specs.custom.monoInputs`, and proposing an attachment reclassification (`mke2-polar-plot.png`: `Photo → Polar Pattern` with inline thumbnail); click **Approve All** to apply atomically.

![CUJ-20a Model Spec & Port Hygiene Warnings Banner and Power & Physical Traits](images/cuj20-hygiene-and-typed-specs.png)

![CUJ-20b Typed AV Specs Edit Mode (Selects, Multi-Select Pickup Pattern Chips & Power/Rack Traits)](images/cuj20-typed-specs-edit.png)

![CUJ-20c Model Metadata Cleanup & Null Spec Key Deletion in Enrichment Queue](images/cuj20-enrichment-cleanup.png)

---

## CUJ-21 — Numeric RF MHz Overlap Detection & Empty Bulk Pool / Model Deletion (`/rf`, `/models/:id`)

1. **Numeric RF MHz Overlap Warnings (`/rf`, Light & Dark Mode):** Open **RF & Wireless Overview** with two wireless groups whose `rfMinMhz`–`rfMaxMhz` bounds intersect (`Q1-6` `470–526 MHz` and `R1-6` `520–576 MHz`); confirm numeric MHz range pills on each band header and the **Frequency Overlap Warnings (1)** card highlighting `520–526 MHz shared between Q1-6 (470–526 MHz) and R1-6 (520–576 MHz)` in both Light and Dark themes.
2. **Mixed-Qty Bulk Stock Pool Removal & Permanent Bulk Model Deletion (`/models/:id`):** Open a bulk model (`White Spike Tape 1/2"`) with both an active pool (`4`) and an unreferenced `0`-qty pool; confirm aligned `Transfer` / `Remove Pool` rows, click **Remove Pool** to delete the empty pool cleanly, then zero the remaining pool and verify **Delete Model** opens the permanent delete confirmation dialog.

![CUJ-21a RF Overview with Numeric MHz Bounds & Frequency Overlap Warnings](images/cuj21-rf-overlaps.png)

![CUJ-21b RF Overview Frequency Overlap Warnings in Dark Mode](images/cuj21-rf-overlaps-dark.png)

![CUJ-21c Bulk Model with Mixed Active & Empty 0-Qty Pools Showing Remove Pool](images/cuj21-bulk-empty-pool-delete.png)

---

## CUJ-22 — MCP Creation Proposals: New Models, Linked Units, Bulk Stock & Duplicate Retargeting (`/enrichment`)

1. **Creation Proposals Queue (`/enrichment` → `New Creations`):** Stage a batch invoice containing a brand-new model (`Radial J48 Active DI`) with a linked `×2` unit creation proposal (cost `$0.00`, deferred new manufacturer & supplier), a duplicate model proposal (`Shure SM-58 Vocal Mic`) with a linked unit, and a bulk stock addition (`+10`); verify the **New Creations** tab, duplicate **Possible existing catalog match** banner, and inline pre-approval overrides.
2. **Duplicate Retargeting & Atomic `Approve Model + Linked`:** Click **Use Existing Model (& Re-link 1)** on the duplicate proposal to re-point its linked unit onto the existing `Shure SM58` model, then click **Approve Model + 1 Linked** on `Radial J48 Active DI` and verify the new model, deferred manufacturer/supplier, and 2 sequentially tagged `$0.00` units are created atomically.

![CUJ-22a New Creations Queue with Duplicate Match Warning, Linked Units & Bulk Stock](images/cuj22-creation-proposals.png)

---

## CUJ-23 — Wireless Families Taxonomy & Cross-Family RF Role Grouping (`/taxonomy?tab=wireless_families`, `/rf`)

1. **Wireless Families Registry (`/taxonomy` → `Wireless Families`):** Open the **Wireless Families** tab and verify seeded bidirectional compatibility pairs (`Sennheiser EW-D ↔ Sennheiser EW-DX`, `Sennheiser EW G3 ↔ EW G4`, `Shure PSM 900 ↔ PSM 1000`).
2. **Cross-Family Combined RF Band Card & Role Dividers (`/rf`):** With an `EW-DX` mic transmitter in `Q1-6` alongside existing `EW-D` receivers in `Q1-6`, open **RF & Wireless Overview** and confirm both families combine into one `Sennheiser EW-D / Sennheiser EW-DX` band card with **Mic Receivers** and **Mic Transmitters** divider rows.

![CUJ-23a Wireless Families Taxonomy with Bidirectional Compatibility Badges](images/cuj23-taxonomy-wireless.png)

![CUJ-23b RF Overview Combining EW-D + EW-DX with Mic Receivers / Mic Transmitters Dividers](images/cuj23-rf-combined-roles.png)
