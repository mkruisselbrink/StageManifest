<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# Interactive 2D Stage Plots, 3D Verticality & AC Power Budgeting

Interactive SVG stage plot canvas with Festival Base inheritance, 3D verticality cable runs, venue power drops, live 80%/100% AC circuit load verification, unified printable Advancing Packet, mobile layout, dark mode, and multi-tap stringer ratings.

- **Back to index:** [CUJ Index](README.md)
- **Executable spec:** [`docs/scripts/cuj-stage-plots.ts`](../../docs/scripts/cuj-stage-plots.ts)
- **Coverage:** 1 journey · 9 Retina screenshots

---

## CUJ-14 — Interactive 2D Stage Plot, 3D Verticality, AC Power Budgeting & Advancing Packet (`/events/:id` → `Stage Plot`)

1. **Interactive SVG Stage Plot Canvas & Festival Base Layer:** Open `Summer Park Festival` → **Stage Plot**; verify the shared **Festival House Base** stage layout (32 ft × 20 ft stage + 14 ft Audience/FOH zone) with placed PA mains (`Main L`, `Main R` at 6 ft elevation), `Mains Tree (Ch 1–2)` station at 10 ft elevation, `Drums Riser`, `Guitar Rig`, `DX168 Stagebox`, `SL Strip` (15 ft built-in cord), `FOH SQ-5` console, and two labeled Venue Power Drops (`SL 20A` and `SR 20A`, each `20A / 120V`, `2× NEMA 5-15R Outlet`); verify only unplaced Patch List devices/channels appear in **Place from Patch List**.
2. **3D Verticality & Cable Run Inspector:** Select `Mains L XLR` on the canvas verifying the selection halo, full 3D length breakdown (`Total: 26 ft (11.4 horiz + 10.0 elev/vert + 4.1 slack)`), human-readable inventory verdict (`Match: Too short (max 25 ft)`), healthy blue signal run (`Kick XLR · 13ft`) alongside red shortfall runs, `Cord Ownership`, and `Sync Length to Patch Row` controls.
3. **Venue Power Drop Inspector & Multi-Act Festival Base Inheritance:** Select `SR 20A` to inspect voltage (`120V`), breaker rating (`20A`), and NEMA receptacle slots; switch to an individual act verifying inherited Festival Base nodes, place an unplaced channel from **Place from Patch List**, and save the updated Stage Plot.
4. **AC Power Schedule & Cable Verification:** Verify the **AC Power Schedule & Cable Verification** panel showing `SL 20A` (`36%`, green bar, `7.2A · 860W`), `SR 20A` (`83%`, amber bar, `16.7A · 2000W`), errors sorted before warnings (`Mains L XLR`, `SLink Trunk`, `SR 20A` >80% continuous load warning, and unpowered `FOH SQ-5` warning).
5. **Unified Advancing Packet Modal, `@media print`, Mobile (`390×844`) & Dark Mode:** Open **Advancing Packet**, select Stage Plot + AC Power Circuit Schedule + Patch Sheet, capture the modal and US Letter Portrait `@media print` confirming crisp vector SVG, circuit panel sub-labels, `83% ⚠ >80%` amber highlight, and clean section breaks into the full Patch Sheet & Festival Changeover Matrix; verify zero horizontal page overflow at `390×844` mobile and accessible dark-mode contrast on the Stage Plot canvas and power schedule.
6. **Multi-Tap Stringer Read-Only Overview & AC Electrical Ratings Editor:** Open `50ft 5-Tap Stage Stringer` in read-only **Overview** to verify `Mid-cable taps:` (`@ 10 ft`, `@ 20 ft`, `@ 30 ft`, `@ 40 ft`), then open **AV Specs & Readiness** → **Edit Model** to verify editable intermediate stringer taps and the context-gated **AC Electrical Ratings** card (`5 AC outlets (from ports/ends)`, `Max Pass-Through / Strip (A): 15`) positioned below ports/interconnect.

![CUJ-14a Interactive 2D Stage Plot Canvas & AC Power Schedule (Light Mode)](images/cuj14-stage-plot-canvas.png)

![CUJ-14b Signal Cable Run Inspector with 3D Verticality Breakdown & Selection Halo](images/cuj14-stage-plot-run-inspector.png)

![CUJ-14c Venue Power Drop Inspector (Voltage, Breaker & Receptacle Outlets)](images/cuj14-stage-plot-drop-inspector.png)

![CUJ-14d Print Advancing Packet Configuration Modal](images/cuj14-advancing-modal.png)

![CUJ-14e Unified Printable Advancing Packet — Stage Plot, AC Power Schedule & Patch Sheet (@media print)](images/cuj14-advancing-print.png)

![CUJ-14f Mobile (390×844) Stage Plot & Responsive AC Power Schedule](images/cuj14-stage-plot-mobile.png)

![CUJ-14g Interactive 2D Stage Plot Canvas & AC Power Schedule (Dark Mode)](images/cuj14-stage-plot-dark.png)

![CUJ-14h Multi-Tap Stringer Read-Only Overview with Mid-Cable Taps](images/cuj14-stringer-readonly.png)

![CUJ-14i Multi-Tap Stringer Interconnect & AC Electrical Ratings Editor](images/cuj14-stringer-ac-editor.png)
