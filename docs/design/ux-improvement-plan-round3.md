# StageManifest — Round 3 UX, Accessibility & Consistency Improvement Plan

Synthesized from 5 independent fresh-context subagent audits of all **63 Retina CUJ screenshots**, User Guide screenshots, CUJ scripts, and application/server code, refined via `/grill-me` product decisions.

## Locked-In Product Decisions

1. **Scope:** Execute all 4 phases (`A`–`D`) including full mutating CUJ coverage, followed by a fresh-context Round 4 UX audit loop until no real issues remain.
2. **Event Timezones (`R3-P0-1`):** Use `INSTANCE_TIMEZONE` consistently for both display and Create/Edit Event modals; default `INSTANCE_TIMEZONE` to the server host's local IANA timezone (`Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'`) when unset; display the timezone abbreviation everywhere; validate `endAt > startAt` client + server (`400`).
3. **Closed Events (`R3-P0-10`):** Lock gear list, dates, pack check-offs, waivers, exclusions, and WSS import once `Returned` or `Cancelled` (client + server), while still allowing admins to edit post-show `Notes` / `Crew Notes`.
4. **Bulk Stock Pool Modal (`R3-P0-2`):** Detect existing `(model, location/container)` pools live, display current count with an explicit **Add (`+`)** vs **Set exact (`=`)** toggle (defaulting to **Add** with live `"10 → 15"` preview), and support inline quantity edits on rows.
5. **Default `Home Location` (`R3-P0-12`):** Default to the first top-level root location (`parentLocationId === null`) and remember the last-chosen location in the current session; show hierarchy (`Main Warehouse › Cable Bin A`) inside `<sm-location-picker>`.
6. **Resolving Issues (`R3-P1-15` / `R3-P1-10`):** Open a compact **Resolve Issue** modal with optional `Resolution Notes` + opt-in `"Also mark unit Available"` checkbox (pre-checked when resolving the last open blocking issue on a `Needs Repair` unit), add inline `Resolve` on Unit Detail, default `/issues` to `Open`, and support `Reopen`.
7. **Crew RBAC (`R3-P0-6`):** Block financial `receipt` attachments (`GET /api/units/:id` + `GET /api/attachments/:id/file`) and hide `Order #` and `Purchase Date` (alongside `Purchase Cost`) for `crew`, keeping `Supplier` visible.
8. **Dark Mode Primary Buttons (`R3-P0-5`):** Split foreground link accent (`--sm-accent: light-dark(#2563eb, #60a5fa)`) from filled button/nav accent (`--sm-accent-fill: #2563eb` with `#ffffff` = `5.17:1` WCAG AA); strengthen dark input/card borders; unify token CSS into a single source.
9. **Toast Placement (`R3-P1-2` / `R3-P1-17`):** Top-right aligned with the header bar on desktop (`top: 0.65rem; right: 1rem`), bottom-center on mobile, auto-clearing whenever a modal opens.
10. **Mobile Topbar (`R3-P1-14`):** Compact 1-row sticky mobile topbar (`☰ Menu`, `StageManifest`, `🔍` Search/Scan toggle expanding global scan bar on demand), move user identity into the mobile drawer, anchor drawer `Sign out` to bottom (`margin-top: auto`), raise mobile touch targets (`>= 44px`), and switch `.kv-grid` to `minmax(140px, 1fr)`.
11. **Pack/Return Mode (`R3-P1-3`):** Keep individual `Pack` / `Return` buttons on containers plus an explicit **`Pack + Contents`** / **`Return + Contents`** shortcut when remaining children exist; green completed states; hide dead `Return` buttons during Packing; static `Packed` pill during Return; `Unassign (✕)`; `Remaining only` toggle; accurate return-scan errors & Snipe-IT QR scan handling.
12. **Container Exclusions & Plan Pinning (`R3-P1-4` / `R3-P1-5`):** Remove the duplicate right-column `Container Children & Exclusions` card; unify exclusions, container bulk, and child health badges inline under Gear List container rows; display and allow pinning specific units and editing notes on Gear List rows.
13. **Valuation Missing Cost Audit (`R3-P1-16`):** Render `report.missingCostItems` inline on Valuation (clickable links to each unpriced unit/model, amber highlight when `> 0`) matching the KPI count 100%, with a secondary link to `/catalog?missingCost=1`.

---

## Execution Phases

### Phase A — P0 Security, Data Integrity, Timezones & Print Fixes

- `R3-P0-1`: Server `INSTANCE_TIMEZONE` host-local default (`packages/server/src/config.ts`), TZ-aware `datetime-local` helpers (`formatters.ts` / `sm-event-edit-modal.ts`), `timeZoneName: 'short'`, `endAt > startAt` client + server validation (`400`), prevent draft wipe while modal open.
- `R3-P0-2`: Bulk Stock Add/Set existing-pool detection, `Add (+)` vs `Set exact (=)` mode with live preview, inline row quantity edit, prevent empty-destination & 0-qty Transfer traps (`sm-bulk-view.ts`, `sm-model-units-tab.ts`).
- `R3-P0-3`: `Cancel Event` `<sm-confirm-dialog danger>` + visual separation of destructive transitions + in-flight transition/override disabled states (`sm-event-pack-tab.ts`, `sm-event-pack-modals.ts`).
- `R3-P0-4`: Reparent child locations before deleting in `DELETE /api/locations/:id` (`taxonomy-routes.ts`), show moved unit/bulk/child summary in Merge modal (`sm-taxonomy-modals.ts`), add `Parent Location` picker in Create & Edit Location (`sm-taxonomy-view.ts`, `sm-taxonomy-modals.ts`).
- `R3-P0-6`: Filter `kind !== 'receipt'` for non-cost principals in `unit-routes.ts`, enforce `canViewCosts` on `receipt` downloads in `issue-attachment-routes.ts`, hide `Order #` & `Purchase Date` for `crew` in `sm-unit-readonly.ts`, plus server RBAC tests.
- `R3-P0-7`: Fix `Apply Specs to Model` to write canonical `coverage` and `frequencyRange` keys with `try/catch` (`sm-model-detail-view.ts`).
- `R3-P0-8`: Reset `min-height: 0; overflow: hidden;` in `@media print` for Avery 5160 & Thermal Roll labels, add `:last-child { page-break-after: auto; }`, `@page` rules, and persistent selection across filters (`sm-label-sheet-panel.ts`).
- `R3-P0-10`: Enforce closed-event (`returned` / `cancelled`) plan immutability in UI (`sm-event-detail-view.ts`, `sm-event-edit-modal.ts` notes-only mode) and server routes (`event-items-routes.ts`, `event-routes.ts`).
- `R3-P0-12`: Default `Home Location` to first root location + session memory (`sm-add-unit-modal.ts`, `sm-add-model-modal.ts`, `sm-bulk-view.ts`, `sm-model-units-tab.ts`), hierarchical `<sm-location-picker>`, first-run CLI command wrap + Copy button + disabled form (`sm-login-view.ts`).
- Plus `expand-event.ts` 2nd-container-child quantity fix & `event-items-routes.ts` duplicate-line scan lookup fix.

### Phase B — Dark Mode WCAG, Offline Mode, Sticky Routes, Combobox & Core A11y

- `R3-P0-5`: Single-source token system (`--sm-accent-fill`, stronger dark borders, placeholder token, `.badge-accent`, `.badge-info`, `.input:disabled`, shared `.link-btn`, `:focus-visible` across buttons/nav/links, `::slotted([slot='footer'])` flex gap in `sm-modal.ts`).
- `R3-P0-9`: Offline Venue Mode fixes (decouple phase from editability in `sm-event-pack-units.ts` and `sm-event-pack-bulk.ts`; explicit offline readiness/conflicts notice in `sm-event-readiness-panel.ts`).
- `R3-P0-11`: Unconditional URL query sync in `sm-catalog-view.ts`, `sm-assets-view.ts`, `sm-containers-view.ts`; fix crew `Categories` KPI route + offline gating in `sm-dashboard-view.ts`.
- `R3-P0-13`: `<sm-combobox>` & `<sm-connector-multi-picker>` fixes (replace-on-type, click-to-reopen, `aria-activedescendant`, option IDs, `scrollIntoView`, primary-button check, `label`-only collapsed display + ellipsis, Safari/Firefox modal light-dismiss guard); keyboard-accessible file inputs (`sm-attachment-manager.ts`, `sm-event-detail-view.ts`) + clickable table/card rows; full `sm-dirty` coverage on `sm-model-specs-tab.ts` + back-link discard guards; `@input` commit on `SmWeightInput` (with `oz` + `unitSystem`) and `SmMoneyInput`.
- `R3-P1-2` / `R3-P1-17`: Top-right desktop / bottom-center mobile `<sm-toast>` with auto-clear on modal open.

### Phase C — Pack Sheet, Pack/Return, Exclusions, Issues, Mobile & Cross-View Consistency

- `R3-P1-1`: 3-section fixed-column Print Pack Sheet (`sm-event-pack-sheet.ts`) with nested container bulk & `EXCLUDED` mounted units, consumable `—` IN, planned container expansion, effective weights/costs, `@page` rules.
- `R3-P1-2` / `R3-P1-3` / `R3-P1-8`: Bulk source pool `it.source !== 'container_child'` + bin badge + stock cap; Return/Pack green completed states, `Pack + Contents` / `Return + Contents`, `Unassign`, `Remaining only`, accurate return-scan & Snipe-IT QR scan, `409` consequence copy + `Cancel` autofocus + crew `403` missing-items modal + override `activity_logs` entry.
- `R3-P1-4` / `R3-P1-5`: Single inline Container Exclusions + container bulk + health alerts on Gear List; show/edit pinned units & item notes on Gear List (`sm-event-gear-list.ts`, `sm-event-readiness-panel.ts`).
- `R3-P1-6`: Containers tree health/missing-weight badges, model subtitles, non-container Move parent support + cycle guard + `<sm-unit-picker>` + `slot="footer"` (`sm-containers-view.ts`).
- `R3-P1-9` / `R3-P1-10` / `R3-P1-11` / `R3-P1-12`: Fix dead `Edit Model` on Units/Files + duplicate `Cancel Editing`/`Cancel` bars; rename `Current Location` + always show physical whereabouts; inline Issue Resolve on Unit Detail; `Edit Unit` inherited location + humanized/inherited spec override hints; Interconnect & Polar `-12 dB`/FR ticks + auto-detect attachment kind + confirmed attachment delete.
- `R3-P1-13` / `R3-P1-14` / `R3-P1-15` / `R3-P1-16`: Persist `unitSystem` + sync `sm-theme` on boot + fix API token expiry TZ shift + `Expired` badge + secret `Dismiss`; 1-row mobile topbar + expandable global scan + drawer user info/footer + 44px touch targets + 2-col mobile Unit Detail; Issues `Open` default + Resolve modal (`Resolution Notes` + `Mark unit Available`) + `Reopen`; Valuation inline `missingCostItems` + right-aligned financials + Totals + print hiding; Enrichment confirm `Reject` + Select-All + human weight/cost formatting.
- Cross-view consistency normalization: unify `Missing` (`badge-danger`), event status badge colors, Title Case enums (`Admin`/`Crew`, `Assigned`/`Pinned`/`Container Child`, `Mic Receiver`, `Male`/`Female`, `Manual (PDF)`), and Rule-of-Two `<sm-combobox>` adoption (Container Move, Location Merge, Apply Kit, Pack Assign, Kit Pin, Model Ports).

### Phase D — P2 Polish, Real-Mutating CUJs, User Guide & Round 4 Fresh Audit Loop

- Right-aligned numeric/currency columns across tables, stop uppercasing `dB`, wider search tracks, `AH` monogram fix, Catalog Grid/subtitle/segmented toggle cleanup, Dashboard row links & `Bulk & Consumables` label, Crew Settings width cap & single-option photo uploader, duplicate `<datalist>` fix, missing `try/catch` guards.
- Upgrade CUJ suite so every modal is actually submitted & verified (Location Merge, Bulk Transfer/Add/Inline, Container Move, Enrichment Approve, WSS Export/Import, `Back to Planned`, `Cancel Event` confirm, `N2` conflict & `N4` stray-scan overrides, `Measurement Units` Metric, Change Password, Token Revoke, Photo upload, Assets → Labels handoff, full-page print capture), update `docs/cujs/README.md` & `docs/user-guide.md`, visually inspect all refreshed PNGs, and run a fresh-context Round 4 UX audit!
