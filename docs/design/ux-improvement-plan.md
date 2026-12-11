# StageManifest UX Audit & Improvement Plan

Prioritized improvements identified by executing and visually auditing all 12 Critical User Journeys in [../cujs/README.md](../cujs/README.md). Each item includes a **Cross-CUJ Guard** ensuring fixes improve clarity without regressing other journeys.

---

## P0 — Broken Flows & High-Confusion Blockers (Fix First)

### 1. Fix Sign-Out Session Clearing, Reset Route on Logout & Guard Admin Routes for `crew` (CUJ-12)

- **Problem:** Signing out from `/settings`, `/valuation`, or `/enrichment` leaves the URL on that path, and reloading right after sign-out can retain the session if `POST /api/auth/logout` fails or doesn't clear the cookie cleanly.
- **Fix:** Verify/fix `POST /api/auth/logout` session revocation & cookie clearing, call `navigateTo('/')` in `sm-app.ts` on logout, and redirect `crew` users away from admin-only routes (`/valuation`, `/enrichment`) to `/`.
- **Cross-CUJ Guard:** Preserve deep-link navigation when an already-authenticated user reloads a valid URL (`/u/00011`, `/events/:id`).

### 2. Remove Legacy Flat Cable Specs Entirely & Add Top Save Bar in `AV Specs & Readiness` (CUJ-4)

- **Problem:** On `Cables` models, both **Interconnect (Cable / Snake / Box)** and the old flat **Structured AV Specs (Cables)** card render together (duplicating `Length` and `Connectors`), and the **Save Specs & Rules** button sits below the fold in the second card.
- **Fix:** Remove `cableType`, `connectors`, `lengthFt`, `lengthM`, and `channels` from `ModelSpecs` and `CATEGORY_SPEC_SCHEMAS.cable` completely (migrating existing values into `specs.interconnect` via SQLite migration and updating `snipeit-import` to write `specs.interconnect` directly), and place a unified **Edit / Cancel / Save Specs & Rules** bar at the top of `sm-model-specs-tab`.
- **Cross-CUJ Guard:** Non-cable categories (`mixer_interface`, `microphone`, `speaker`, `wireless`, etc.) continue rendering their typed `CATEGORY_SPEC_SCHEMAS` fields identically, now with the same convenient top Save bar.

### 3. Humanize `Pack & Return` Tab When Event Is Still `planned` (CUJ-9)

- **Problem:** Opening **Pack & Return** on a `planned` event displays cryptic `→ packing` / `→ cancelled` buttons and `Assigned Units (0)`, making it look like planned gear is missing.
- **Fix:** Use human-readable transition buttons (**Start Packing**, **Mark Packed**, **Load Out (On Site)**, **Mark Returned**, **Cancel Event**). While `planned`, show a clear callout explaining that clicking **Start Packing** materializes the pack list from planned items and expands containers, plus a read-only preview of planned items.
- **Cross-CUJ Guard:** Keep the `packing` / `packed` / `on_site` / `returned` barcode check-off workflow fast and unchanged once packing starts.

### 4. Complete Settings View: Change Password + Scoped API Tokens (CUJ-12)

- **Problem:** Settings lacks a **Change Password** form (endpoint `POST /api/auth/password` already exists), and the API Token card has no scope checkboxes, expiry selector, or usage hint.
- **Fix:** Add a **Change Password** card (available to both `admin` and `crew`) and add scope checkboxes (`catalog:read`, `enrichment:write`, `events:read`, etc.) + optional expiry + one-line MCP/CLI usage hint to the admin API Token card.
- **Cross-CUJ Guard:** Keep API Token management strictly hidden from `crew` users.

---

## P1 — High-Friction Workflows & Navigation Gaps

### 5. Event Plan & Readiness Actionability (CUJ-8)

- **Fix:**
  - Add inline **Waive (House)** toggle and **+ Add Suggested** button directly on shortfall rows in **Cable & RF Readiness** (wiring existing `/api/events/:id/waivers/:kind` and readiness suggestions).
  - Fix `Apply Kit` button text wrapping (`white-space: nowrap`), allow inline quantity editing (`-` / `+`) on gear list rows, and make model names clickable to `/models/:id`.
  - Replace raw `error` conflict badge with `Overbooked` / `Conflict` and link to the overlapping event.
- **Cross-CUJ Guard:** Keep the Plan tab compact enough to scan Gear List + Readiness + Conflicts side-by-side at 1440px.

### 6. Cable Facets & Cleaner Category-Filtered Catalog Table (CUJ-2, CUJ-4)

- **Fix:**
  - Extend `<sm-spec-filter-bar>` for `cable` to facet by **Signal Type** and **Connector** (from `specs.interconnect`) in addition to **Length**.
  - Hide the redundant `CATEGORY` column when `/catalog` is filtered to a single category.
  - Fix `1 units` → `1 unit` pluralization across Catalog and Containers.
- **Cross-CUJ Guard:** When viewing `All categories`, keep the `CATEGORY` column visible and sortable as before.

### 7. Make Every Tag & Model Reference Clickable Across Operations Views (CUJ-4, CUJ-6, CUJ-7, CUJ-10)

- **Fix:**
  - **Containers (`/containers`):** Make container & child rows clickable to `/u/:tag`; hide redundant `1 unit` pill on leaf children.
  - **Bulk (`/bulk`):** Make model names clickable to `/models/:id`.
  - **RF Overview (`/rf`):** Display friendly system family name (not raw slug `sennheiser-ew-d`) and make asset tags clickable to `/u/:tag`.
  - **Issues (`/issues`):** Make asset tags clickable to `/u/:tag`, show unit/model name, and add an `Open / Resolved / All` filter.
  - **Kits (`/kits`):** Add an **Edit Kit** modal, confirm before deleting (`<sm-confirm-dialog>`), and make model names clickable.
- **Cross-CUJ Guard:** Ensure click targets don't interfere with row action buttons (`Resolve`, `Transfer`, `-1`/`+1`, `Delete`).

### 8. Taxonomy Search/Filter & Confirmation + Selective Enrichment Approval (CUJ-11)

- **Fix:**
  - Add a search/family filter input to **Signal Types** and **Connector Types** tabs in `/taxonomy`, fix the `Family` placeholder width, and require `<sm-confirm-dialog>` before deleting built-in entries.
  - Add per-field checkboxes to **AI Enrichment Review Queue** (`/enrichment`) with friendly field labels (wiring the existing selective `approvedKeys` API).
- **Cross-CUJ Guard:** Keep `Approve All` as a 1-click default so fast review stays effortless.

---

## P2 — Ergonomics & Visual Consistency

### 9. Humanize Status Badges & Complete Unit Spec Overrides Editor (CUJ-5)

- **Fix:**
  - Map raw snake_case statuses (`in_container`, `at_location`, `needs_repair`, `on_site`) to clean display labels (`In Container`, `At Location`, `Needs Repair`, `On Site`) via a shared formatter helper.
  - Remove the `.slice(0, 6)` cap in `sm-unit-edit-form.ts` so all category schema fields are overridable, using proper `<select>` / checkbox controls for enum & boolean fields.
- **Cross-CUJ Guard:** Keep underlying API enum values unchanged.

### 10. Sidebar Bulk Count Alignment (CUJ-1, CUJ-4)

- **Fix:** Show total bulk item quantity (`16`) or clarify tooltip on the sidebar `Bulk & Consumables` badge so it matches the Dashboard `Bulk Items` KPI.
