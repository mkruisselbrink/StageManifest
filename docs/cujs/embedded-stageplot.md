<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# Embedded WebStagePlot Studio, Readiness Reconciliation & Advancing

Two-origin embedded WebStagePlot editor inside flex-fill 100dvh Event workspace, in-embed [Main Stage ▾] [+] [⋯] document switching & Fullscreen mode, live Event Gear placement & StageManifest Model linking, cross-app Readiness shortfall reconciliation with live catalog-updated push, unified Advancing Packet printing, dark mode, mobile responsiveness, and offline fallback outer doc bar + stored SVG/patch previews.

- **Back to index:** [CUJ Index](README.md)
- **Executable spec:** [`docs/scripts/cuj-embedded-stageplot.ts`](../../docs/scripts/cuj-embedded-stageplot.ts)
- **Coverage:** 2 journeys · 15 Retina screenshots

---

## CUJ-13 — Embedded WebStagePlot Studio, In-Embed Multi-Stage Switching & Readiness Reconciliation (`/events/:id?tab=stage-plot` & `?tab=plan`)

1. **Live Embedded Studio (`Stage Plot & Patch`):** Open `Summer Park Festival` → **Stage Plot & Patch**, verify the compact 1-row Event header and flex-fill desktop container (zero outer page scrollbar, outer doc bar hidden while live guest is connected), and launch `Main Stage` inside `<sm-embed-app-frame>` (falling back cleanly to the compact fallback outer doc bar + stored `derivedExports` SVG/patch previews when offline or unconfigured). Verify `Event Gear` tracks packed counts (`0 / 2 placed`), place `EV Everse 8 Powered Speaker`, link a Vocal Mic to `Shure SM58 Vocal Mic`, click **Save to StageManifest**, add `VIP Courtyard` and switch back to `Main Stage` via the in-embed `[Main Stage ▾] [+] [⋯]` switcher, and verify Fullscreen mode.
2. **Readiness Reconciliation, Cable Runs, Advisories & Live `catalog-updated` Push:** Switch to **Plan & Readiness** confirming `embeddedModelDemands` surfaces `Shure SM58 Vocal Mic` (`Short 1`) alongside `embeddedPreflight`; click **`+ Add 1 to Event`** to resolve the shortfall and verify live `catalog-updated` pushes updated `1 / 1 placed` counters into the embedded editor without reloading the iframe. Also verify `Stage Plot Pre-Flight` highlights, length-aware `Length-Verified Stage Cable Runs` (`Too Short` / `OK`), and `Stage Plot Advisories` (`Unlinked Gear`).
3. **Dark Mode Theme Propagation:** Switch **Settings → Theme** to `Dark`, return to **Stage Plot & Patch**, and verify `resolveEmbedTheme` keeps the embedded canvas and controls legible in dark mode.

![CUJ-13a Flex-Fill Embedded WebStagePlot Studio & In-Embed Main Stage ▾ / + / ⋯ Switcher](images/cuj13-embedded-stageplot-studio.png)

![CUJ-13b Embedded WebStagePlot Expanded Patch Drawer](images/cuj13-embedded-patch-drawer.png)

![CUJ-13c Embedded WebStagePlot 2. Tech Pack View (Patch, Nodes & Power)](images/cuj13-embedded-tech-pack.png)

![CUJ-13d Plan & Readiness Reconciliation with Embedded Model Demands](images/cuj13-readiness-reconciliation.png)

![CUJ-13e Plan & Readiness Pre-Flight Warnings, Length-Verified Cable Runs & Unlinked Advisories](images/cuj13-readiness-warnings-advisories.png)

![CUJ-13f Plan & Readiness Blocking Pre-Flight Error State](images/cuj13-readiness-error.png)

![CUJ-13g Stage Plot & Patch in Dark Mode](images/cuj13-stageplot-dark.png)

![CUJ-13h Plan & Readiness Shortfalls & Conflicts in Dark Mode](images/cuj13-readiness-dark.png)

---

## CUJ-14 — Unified Advancing Packet, Mobile Layout & Crew Offline Stage Plot Preview (`/events/:id` (`Advancing Packet`, `@media print`, Crew Offline))

1. **Advancing Packet Configuration & `@media print`:** Open **Advancing Packet**, select `Main Stage: Headliner` from the Stage Plot / Act picker (omitting `VIP Courtyard`), toggle **Stage Plot (vector SVG)**, **AC Power Circuit Schedule**, and **Input / Output Patch List**, and print US Letter Portrait output.
2. **Mobile (`390×844`) & Crew Offline Venue Preview:** Verify zero horizontal page overflow at `390×844`, pin the event offline via **⋯ → Pin Offline**, go offline (`Offline — Read-Only Venue Mode`), and confirm **Stage Plot & Patch** displays the offline fallback outer doc bar (`⋯` options) and renders stored `derivedExports.plotSvgs` (`<img src="blob:...">`) + `patchSheet` tables with `"Offline preview — connect once to load the interactive Stage Plot editor"`.

![CUJ-14a Print Advancing Packet Modal with Act / Stage Layer Picker](images/cuj14-advancing-modal.png)

![CUJ-14b Printable Advancing Packet — Vector Stage Plot, AC Circuits & Patch List (@media print)](images/cuj14-advancing-print.png)

![CUJ-14c Mobile (390×844) Event Stage Plot & Patch Tab](images/cuj14-stageplot-mobile.png)

![CUJ-14d Crew Offline Read-Only Stored Stage Plot & Patch Preview](images/cuj14-offline-stageplot-preview.png)

![CUJ-14e Crew Offline Read-Only AC Power Schedule Preview](images/cuj14-offline-stageplot-power.png)

![CUJ-14f Crew Offline Read-Only Patch List Preview](images/cuj14-offline-stageplot-patch.png)

![CUJ-14g Mobile (390×844) Crew Offline Stored Stage Plot Preview](images/cuj14-offline-mobile.png)
