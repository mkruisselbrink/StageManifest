# Visual Craft, Micro-Geometry & Ergonomics Checklist

Use this checklist during **Phase 1 (Pixels & Flow First, Code-Blind)** inspection of every full screenshot and 1:1 zoomed slice.

## 0. High-Level Workflow Coherence & User Ergonomics

- [ ] **End-to-end journey logic:** Reading the CUJ screenshots in sequence, does the progression from entry → action → confirmation/result feel natural and predictable? Are there any confusing jumps, dead-ends, or "what do I click next?" moments?
- [ ] **Information architecture & mental model:** Are controls, tabs, sections, and modals organized around how a real operator thinks about the job (rather than mirroring internal database tables or implementation details)?
- [ ] **Task friction & sensible defaults:** Does the common 80% case take the minimum sensible number of clicks? Are primary actions visually prominent and positioned near the user's focus, with destructive actions clearly separated and safely guarded?
- [ ] **Cognitive load & progressive disclosure:** Does each screen present the right amount of information at once—neither overwhelming the user with advanced/secondary controls nor hiding essential context behind extra clicks?
- [ ] **Copy & domain clarity:** Are button labels, empty states, warnings, and headings written in plain, action-oriented domain language that immediately explains the consequence of clicking?

## 1. Column Axes & Spatial Alignment

- [ ] **Vertical column straightness:** Trace a vertical line down the left and right edges of inputs, buttons, and badges in every table column. Does a conditional icon, dot, or badge on _some_ rows push controls left or right compared to neighboring rows ("zig-zag" bug)?
- [ ] **Header-to-cell alignment:** Do centered headers (`CH`, `48V`, `LEN (FT)`) sit directly above centered cell controls/values? Do right-aligned numeric/currency headers (`Cost`, `Weight`, `Actions`) align with right-aligned cell contents?
- [ ] **Uniform control height per row:** Across a single table row, do `<input>`, `<select>`, toggle buttons (`48V`), status chips (`Shared w/ Ch 1`), and action buttons (`Details`, `Del`) share the same height and top/baseline alignment?
- [ ] **Consistent row rhythm:** Do sibling rows look roughly balanced in height, or does one pill/chip wrap awkwardly onto 2 lines (e.g., a floating `×` beside wrapped text) while sibling rows stay 1 line?

## 2. Form Control Internals

- [ ] **Numeric input centering & spin-buttons:** Inside narrow `<input type="number">` cells (`CH`, device channel, `LEN`, qty), are digits visually centered (or cleanly aligned) — not pushed off-center by Chrome's invisible hover spin-button gutter?
- [ ] **Select chevron clearance:** Is there clean padding between the `<select>` text and the dropdown chevron, with crisp ellipsis truncation (`text-overflow: ellipsis`) rather than raw mid-letter clipping right up against the arrow?
- [ ] **Calm border weight:** In dense editable tables, are resting input borders restrained (sharpening on hover/focus) instead of creating a harsh wall of heavy double-bordered boxes?
- [ ] **No native style leaks in Shadow DOM:** Do all `<input>`, `<select>`, `<button>`, and `<textarea>` elements inherit font family, size, and theme text color cleanly in both light and dark modes?

## 3. Self-Explanatory State Cues (Zero Mystery UI)

- [ ] **No unexplained dots or color-only markers:** Can a first-time user tell _what_ every colored dot, badge, border, or row tint means **without hovering** and **without opening another panel**? (A plain amber/red dot beside a channel number fails; pair an edge accent with a concise labeled pill like `⚠ 48V off` or `✕ Ch collision`.)
- [ ] **Actionable vs. informational hierarchy:** Do errors stand out clearly from warnings, and warnings from neutral metadata badges?
- [ ] **No raw internal identifiers:** Verify zero raw snake_case slugs, enum keys, UUIDs, or programmer notation (`max(a,b)`) leak into visible labels, badges, tooltips, or modals.

## 4. Signal-to-Noise & Zero Redundancy

- [ ] **No duplicate echoes:** Does any subtitle, pill, or helper tag repeat the exact value already displayed in the input or `<select>` directly above/beside it? (Example anti-pattern: showing a blue `MixPre-10 II Ch 1` pill immediately under `[MixPre-10 II ▼] [ 1 ]` on a direct 1-hop route.)
- [ ] **Proportional column allocation:** Is horizontal space balanced so high-information fields (`Source`, `Mic / DI`, `Stand`, `Device`, `Model Name`) read cleanly without starving next to empty `Notes` or oversized narrow columns?
- [ ] **Empty-state & secondary-row discipline:** Do empty helper rows (`.cell-sub:empty`) collapse completely without leaving dead whitespace gaps?

## 5. Clipping, Overflow & Responsive Integrity

- [ ] **Desktop edge-to-edge fit (`1440px`):** Are the right-most columns (`Actions`, `Del`, `Delta`, totals) 100% visible with zero horizontal clipping or unexpected horizontal scrollbar on standard desktop width?
- [ ] **Modals & dialogs:** Are headers, close buttons, sticky footers, scroll hints, and form grids free of clipping, horizontal overflow, or hidden below-the-fold items without scroll cues?
- [ ] **Mobile (`390×844`) & Dark Mode:** Does primary content appear above the fold without excessive stacked chrome? Are touch targets `>= 44px`? Do horizontally scrollable tabs/tables show a clear scroll cue (fade mask or sticky column) without breaking page-level horizontal overflow? Are borders, muted text, badges, and row highlights high-contrast in dark mode?
- [ ] **Print (`@media print`):** Are headers, columns, page breaks, and footers crisp, complete, and readable in black-and-white / light print styling with interactive edit chrome hidden?

## 6. Fixture Realism Check

- [ ] **Simple + complex paths covered:** Do the CUJ screenshots show both the common everyday configuration (e.g., direct 1-hop patching, simple items) and the complex showcase configuration (e.g., multi-hop snakes, overrides)?
- [ ] **Mixed row states adjacent:** Do table screenshots place warning/error rows right next to clean rows, shared chips next to dropdowns, and long realistic labels next to short labels so alignment or column-width bugs surface immediately?
