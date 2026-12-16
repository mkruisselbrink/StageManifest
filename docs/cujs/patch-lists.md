<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# Event Patch Lists, Multi-Act Festival Base & Changeover Matrix

Multi-hop mixers/stageboxes/subsnakes, stereo pairs & structured shared stands, live hardware/cable validation, Festival House Base inheritance, side-by-side Changeover Matrix, cross-act peak Rollup & Pack List Sync, Two-Tier Cable Readiness, printable Patch Sheet, and crew offline read-only access.

- **Back to index:** [CUJ Index](README.md)
- **Executable spec:** [`docs/scripts/cuj-patch-lists.ts`](../../docs/scripts/cuj-patch-lists.ts)
- **Coverage:** 1 journey · 9 Retina screenshots

---

## CUJ-13 — Event Patch Lists, Multi-Hop Routing, Festival Changeover Matrix & Two-Tier Readiness (`/events/:id` → `Patch List`)

1. **Multi-Hop Patch Devices, Stereo Pair & Input/Output Patching:** Open `Summer Park Festival` → **Patch List**; quick-add `Allen & Heath SQ-5 Console` (`mixer`) from the Event Pack List, then add `DX168 Stagebox` (`upstream → SQ-5`, `100 ft` trunk) and `SL 6x2 Subsnake` (`upstream → DX168 Ch 1`); enable **Festival House Base** and add a Stereo Input Pair (`Orchestra Main L / R`, `Neumann KM 184 Condenser` auto-enabling `48V`, `Extra-Tall / Light Stand` + note `"K&M Stereo Bar"`, _"Share single stand"_ checked so `Ch 2` links `↳ Shared w/ Ch 1 (Orchestra Main L)` and both resolve the full 3-hop chain `SL 6x2 Subsnake Ch 1 → DX168 Stagebox Ch 1 → Allen & Heath SQ-5 Console Ch 1`); add `Kick`, `Lead Vox`, Stereo `Main PA L/R`, and `Wedge 1 (Vox)`.
2. **Live Hardware Validation & Patch Row Details Modal:** Route `Wedge 1` through a send-only `SoundTools CAT Box 4-Ch Send`, disable `48V` on `Neumann KM 184`, collide `Ch 3` onto `SL 6x2 Subsnake Ch 2`, and specify a `50 ft` XLR run (vs packed `25 ft` XLRs); expand the collapsible **Hardware & Cable Validation** banner asserting `duplicate_hop_channel`, `hop_direction_mismatch`, `missing_phantom_48v`, and `cable_too_short` diagnostics (sorted errors first) alongside red/amber row indicators; open **Patch Row Details** (`Owner`, `Multi-Act Changeover Mode`, `Shared Stand With Channel`, `Stand / Mount Note`, `Signal Type`, `Explicit Cable Model`, and `Custom Multi-Hop Routing Chain Override`); restore `Wedge 1` + remove the send-only CAT Box and resolve all issues so error diagnostics clear to 0.
3. **Festival Base Inheritance, Clone Act & Changeover Matrix:** Add **Act 1: Opener** inheriting Festival House Base, mark `Kick` as **Unused**, **Override** `Lead Vox` to `Neumann KM 184` (`+48V ON`), **Clone Act** into **Act 2: Headliner**, revert `Kick`, add a `Dedicated Pre-Wired` guest channel (`Ch 5 Headliner Sax`), and switch to **Changeover Matrix** verifying amber swap highlights (`+48V ON`), compact per-cell routing chains, guest addition badges (`Guest`), and struck-through `Unused` cells.
4. **Cross-Act Peak Rollup, Pack List Sync & Two-Tier Cable Readiness:** Open **Rollup & Sync** confirming `Shared w/ Ch 1` counts **1** `Extra-Tall / Light Stand` (never double-counted), `Rigging: K&M Stereo Bar`, peak gear, `Shielded Cat6 EtherCON 100 ft` trunk suggestion, and peak `+4` `XLR Cable 25 ft` (never double-counted across acts); click **Sync Selected to Event Pack List**; switch to **Plan & Readiness** verifying synced items appear in the Gear List, `Mic Stand` readiness is `OK`, and the **Length-Verified in Patch List** Two-Tier Cable Readiness handoff card suppresses duplicate `XLR Cable` rows.
5. **Printable Patch Sheet (`@media print`):** Capture full-page **Print Patch Sheet** under emulated print media confirming Input Patch, Output / Mix Patch, Multi-Hop Device Map, Event Stand & Rigging Summary, and multi-act Festival Changeover Matrix (both `Inputs` and `Outputs / Mixes` tables) with zero screen chrome.
6. **On-Site Admin Edit, Crew Offline Read-Only, Mobile (`390×844`) & Dark Mode:** Advance `Summer Park Festival` to `on_site`, verify `admin` can still make soundcheck edits on the Patch List while **Peak Rollup** shows the locked Pack List Sync notice; sign in as `crew`, click **Pin Offline**, go offline (`Offline — Read-Only Venue Mode`), open **Patch List** confirming full read-only access (including persisted Act 2 soundcheck notes, offline Changeover Matrix, read-only offline Peak Rollup modal, and offline `@media print` Patch Sheet) with zero edit/sync controls, and verify `390×844` mobile dark-mode layout auto-collapses Patch Devices so Channel 1 is immediately visible above the fold with zero horizontal page overflow.

![CUJ-13a Event Patch List with Multi-Hop Topology, Stereo Pair & Structured Shared Stand](images/cuj13-patch-single.png)

![CUJ-13b Live Hardware & Cable Validation Banner](images/cuj13-patch-validation.png)

![CUJ-13c Patch Row Details Modal (Ownership, Changeover, Shared Stand & Custom Hops)](images/cuj13-patch-row-modal.png)

![CUJ-13d Side-by-Side Festival Changeover Matrix](images/cuj13-patch-festival-matrix.png)

![CUJ-13e Cross-Act Peak Rollup & Pack List Sync Preview Modal](images/cuj13-patch-rollup-sync.png)

![CUJ-13f Two-Tier Cable Readiness Handoff in Plan & Readiness](images/cuj13-two-tier-readiness.png)

![CUJ-13g Dedicated Printable Patch Sheet & Festival Changeover Matrix (@media print)](images/cuj13-patch-print.png)

![CUJ-13h Crew Offline Read-Only Patch List](images/cuj13-patch-crew-offline.png)

![CUJ-13i Mobile (390×844) Dark-Mode Event Patch List](images/cuj13-patch-mobile.png)
