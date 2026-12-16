---
name: cuj-visual-review
description: >-
  Structured protocol for inspecting StageManifest CUJ screenshots and briefing
  fresh-context visual, ergonomics, and workflow review subagents. Use whenever
  capturing or updating CUJ screenshots, auditing UI/UX polish and workflow
  coherence, verifying a new feature visually, or spawning independent subagents
  to review screenshots and UI quality.
---

# CUJ Visual, Ergonomics & Workflow Review Protocol

Follow this procedure whenever evaluating CUJ screenshots (`docs/cujs/images/*.png`) or delegating a visual/UX review to a fresh-context subagent. It prevents six recurring review blind spots: full-page downscaling, reading code too early and rationalizing defects, leading sign-off prompts, happy-path-only fixtures, tunnel-visioning on pixels while missing higher-level workflow/ergonomics friction, and silently dismissing minor issues without looping in the user.

## Step 1 — Generate 1:1 Review Slices for Dense Pages

Full-page Retina captures (`2880×3000+` px) shrink micro-alignment bugs (6px column zig-zags, off-center numbers, mid-word `<select>` clipping, tiny dots) into 1–2 pixels when viewed whole.

Before inspecting (or launching a visual reviewer for) any tall or dense screenshot (tables, editors, multi-card dashboards, long forms):

1. Slice the PNG into zoomed bands in your conversation scratch directory (`<appDataDir>/brain/<conversation-id>/scratch/review-crops/` — never inside `docs/cujs/images/`):
   ```bash
   node .agents/skills/cuj-visual-review/scripts/slice-screenshot.mjs \
     docs/cujs/images/<shot>.png \
     <scratch-dir>/review-crops
   ```
   - On desktop Retina captures (`width >= 2000`), the script automatically trims the static left sidebar (`--trim-sidebar 440`) so dense tables fill the frame at near-1:1 legibility. Pass `--trim-sidebar 0` for modals, print sheets, or mobile captures, or `--crop x,y,w,h` to isolate a specific card/dialog.
2. Inspect **both** the whole screenshot (for macro hierarchy, fold placement, page framing) **and** every zoomed slice (for micro-geometry and typography).

## Step 2 — Pixels-First, Code-Blind Pass (Mandatory Order)

Do **not** read `.ts` or `.css.ts` source files until the visual pass is written down.

1. Open the full screenshots and zoomed slices with `read_file`.
2. Evaluate every screen strictly as a **first-time user with zero knowledge of the implementation**.
3. Apply the full defect taxonomy in [references/visual-craft-checklist.md](./references/visual-craft-checklist.md), scanning explicitly for:
   - **High-level workflow & user ergonomics:** Stepping through the CUJ sequence in order, does the end-to-end flow make intuitive sense? Are primary actions obvious, defaults sensible, cognitive load controlled, and grouping aligned with how an operator thinks (not internal DB/code structure)?
   - Column vertical axes & alignment zig-zags
   - Form control internals (numeric spin-button offset, `<select>` chevron collision, uniform control heights, border noise)
   - Self-explanatory state cues (zero unexplained dots or hover-only tooltips)
   - Redundant pills/subtitles repeating the control immediately above or beside them
   - Right-edge clipping, mid-word truncation, and awkward 2-line wrapping
   - Dark mode, mobile (`390×844`), print (`@media print`), and modal ergonomics
4. Write down every visual oddity, ergonomic friction point, workflow coherence concern, or rough edge **before** touching source code.
5. **Only after locking the visual & ergonomic findings** may you inspect `.ts`/`.css.ts` files to identify root causes, check ARIA/keyboard semantics, or verify edge cases. Never retroactively excuse a visual or UX defect because "the CSS/code was written that way intentionally."

## Step 3 — Audit CUJ Fixture Realism

A clean screenshot can still hide bugs if the CUJ seed only exercises the complex showcase path. Check whether the CUJ script (`docs/scripts/cuj-*.ts`) captures:

- **Simple common case AND complex case** (e.g., direct 1-hop routing _and_ multi-hop subsnake/stagebox routing; single-item _and_ multi-item lists).
- **Mixed states in the same table** (rows _with_ warnings/errors adjacent to rows _without_ them, populated notes next to empty notes, long realistic hardware names alongside short ones) so alignment drift and row-height jumps cannot hide.
- **Role, theme, viewport, and offline/print variants** where relevant (Admin vs. Crew, Light vs. Dark, Desktop vs. `390×844` Mobile, Online vs. Offline read-only, Print view).

If an important real-world state is absent from the CUJ screenshots, flag it as a **Coverage Gap** and expand the CUJ fixture rather than assuming it renders cleanly.

## Step 4 — Briefing Fresh-Context Review Subagents

When delegating to fresh-context `research` subagents, avoid confirmation bias:

- **Never use leading checklists** of recent fixes (never write _"Verify X looks crisp"_, _"confirm zero clipping on Y"_, or list what you just changed).
- **Split visual review from code/domain audit** when doing a major milestone sign-off, OR enforce a strict two-phase order in the prompt: Stage 1 (pixels & flow first, zero source reads, list all raw visual and ergonomic findings) -> Stage 2 (read source to diagnose causes and audit a11y/logic).
- **Provide the pre-sliced crop paths** from Step 1 directly in the subagent's prompt so it inspects dense tables at 1:1 resolution.

### Reusable Subagent Prompt Template

```text
You are conducting an independent, fresh-context visual, ergonomics, and workflow audit of <feature/domain> in `<repo-root>`.

First, read `.agents/skills/cuj-visual-review/SKILL.md` and `.agents/skills/cuj-visual-review/references/visual-craft-checklist.md`.

PHASE 1 (PIXELS & FLOW FIRST — DO NOT READ ANY `.ts` OR `.css.ts` FILES YET):
Inspect these full-page screenshots (in journey order) and 1:1 zoomed slices via `read_file`:
- <list full PNGs>
- <list zoomed slice PNGs from scratch/review-crops/>

Examine every screen strictly as a first-time user with zero context on how this UI was built:
1. Visual craft & micro-geometry: record every place where anything looks weird, misaligned, zig-zagged, off-center, unexplained, redundant, clipped, cramped, boxy, low-contrast, or ambiguous.
2. User ergonomics & high-level flow: stepping through the journey from start to finish, evaluate whether the workflow makes intuitive sense, whether primary actions/next steps are obvious, whether grouping and labels match a real user's mental model (rather than internal data structures), and whether there is unnecessary friction, dead-ends, or cognitive overload. Also note any common real-world states missing from these screenshots.

PHASE 2 (SOURCE & A11Y CORRELATION — ONLY AFTER PHASE 1 NOTES ARE COMPLETE):
Inspect the relevant view/CSS/CUJ files to map Phase 1 findings to exact lines, verify keyboard/ARIA/offline/print behavior, and check for hidden defects. Never dismiss a Phase 1 visual or ergonomic flaw just because the CSS or component was written that way intentionally.

Classify every finding strictly as MUST-FIX (Major), MODERATE, or MINOR per the severity rubric in the skill, with exact screenshot/file references and concrete fixes. Include all MINOR findings and ergonomic suggestions explicitly — do not omit or dismiss them. End with:
`VERDICT: SIGN-OFF (ZERO MUST-FIX CONCERNS)` or `VERDICT: BLOCKED (<N> MUST-FIX CONCERNS)`.
```

## Step 5 — Severity Calibration

Do not downgrade genuine user-facing visual or ergonomic flaws into ignorable `MINOR` nits just because the feature "technically works":

- **MUST-FIX (Major):**
  - Any horizontal/vertical clipping of buttons, actions, values, or primary text at `1440px` desktop or `390px` mobile.
  - Alignment zig-zags (e.g., conditional icons/dots shifting sibling inputs off a shared column axis) or clearly off-center numeric inputs.
  - Unexplained color-only or hover-only state indicators (mystery dots/icons with no visible text cue).
  - Mid-word truncation of key domain fields (`Mic / DI`, `Stand`, `Source`, `Model`) while sibling columns have surplus whitespace, or controls colliding with `<select>` chevrons.
  - Redundant badges/pills/subtitles that repeat the exact value of the control immediately above them in edit mode.
  - Broken contrast in light or dark mode, overlapping toasts/modals, broken ARIA/keyboard navigation, or missing critical CUJ coverage states.
  - High-level workflow dead-ends, misleading/contradictory CTAs, destructive actions lacking clear safeguards, or flows where a first-time user cannot tell how to complete the primary task.
- **MODERATE:** Visual density, polish, or ergonomic friction issues that noticeably degrade scannability, rhythm, or task efficiency (uneven row heights, overly heavy uniform borders, awkward 2-line wrapping of short chips, inconsistent control heights across a row, awkward multi-step detours, unintuitive grouping, or clunky defaults).
- **MINOR:** Small spacing tweaks, copy refinements, subtle ergonomic polish, or nice-to-have workflow enhancements that do not block clarity, correctness, or visual alignment.

## Step 6 — Triage & User Check-In on `MINOR` Findings

**Never silently dismiss `MINOR` findings or subjective ergonomic/workflow suggestions.**

1. Fix all **MUST-FIX (Major)** and clear **MODERATE** issues in the review loop and re-verify with a fresh-context pass until `VERDICT: SIGN-OFF (ZERO MUST-FIX CONCERNS)`.
2. For remaining **`MINOR` findings** (and any higher-level ergonomic/workflow trade-offs where multiple valid designs exist):
   - If a minor item is tiny, unambiguous, and clearly better, feel free to fix it directly.
   - Otherwise, **do not outright dismiss or drop it**. Present a concise, numbered summary of the remaining `MINOR` findings and ergonomic observations to the user (with the screenshot/screen name, 1-line description of the issue, and proposed fix) and ask which ones they want addressed now vs. deferred/skipped.
