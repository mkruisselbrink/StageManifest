// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Declarative Critical User Journey (CUJ) documentation contract and Markdown
 * renderer. Each domain runner (`docs/scripts/cuj-<slug>.ts`) co-locates its
 * `CujDomainSuiteDoc` alongside the Playwright execution steps so `docs/cujs/`
 * stays 1:1 synchronized with the live verification code.
 */

import fs from 'node:fs';
import path from 'node:path';

/** Single Retina screenshot captured by a CUJ runner. */
export interface CujShotDoc {
  /** Base filename without `.png`, matching `snap(name)` / `snapFull(name)` in the runner. */
  readonly shot: string;
  /** Human-readable caption / alt text rendered in Markdown. */
  readonly caption: string;
}

/** Declarative specification for one Critical User Journey. */
export interface CujJourneyDoc {
  /** Journey identifier (e.g. `'CUJ-20'`). */
  readonly id: string;
  /** Human-readable journey title. */
  readonly title: string;
  /** App routes exercised by this journey (e.g. `'/models/:id, /enrichment'`). */
  readonly routes: string;
  /** Ordered user-facing steps verified by the Playwright assertions. */
  readonly steps: readonly string[];
  /** Screenshots captured by this journey in execution order. */
  readonly shots: readonly CujShotDoc[];
}

/** Domain-grouped CUJ suite mapping 1:1 between `docs/scripts/cuj-<slug>.ts` and `docs/cujs/<slug>.md`. */
export interface CujDomainSuiteDoc {
  /** Domain slug shared by `docs/scripts/cuj-<slug>.ts` and `docs/cujs/<slug>.md`. */
  readonly slug: string;
  /** Domain guide title. */
  readonly title: string;
  /** Short overview of what this domain suite verifies. */
  readonly summary: string;
  /** Relative path to the executing TypeScript script from repo root. */
  readonly scriptPath: string;
  /** Ordered journeys implemented in this runner. */
  readonly journeys: readonly CujJourneyDoc[];
}

const GENERATED_HEADER =
  '<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->';

/** Renders a single domain guide (`docs/cujs/<slug>.md`). */
export function renderCujSuiteMarkdown(suite: CujDomainSuiteDoc): string {
  const totalShots = suite.journeys.reduce((acc, j) => acc + j.shots.length, 0);
  const lines: string[] = [
    GENERATED_HEADER,
    '',
    `# ${suite.title}`,
    '',
    suite.summary,
    '',
    `- **Back to index:** [CUJ Index](README.md)`,
    `- **Executable spec:** [\`${suite.scriptPath}\`](../../${suite.scriptPath})`,
    `- **Coverage:** ${suite.journeys.length} ${suite.journeys.length === 1 ? 'journey' : 'journeys'} · ${totalShots} Retina ${totalShots === 1 ? 'screenshot' : 'screenshots'}`,
    '',
  ];

  for (const j of suite.journeys) {
    lines.push('---', '', `## ${j.id} — ${j.title} (${j.routes})`, '');
    j.steps.forEach((step, idx) => {
      lines.push(`${idx + 1}. ${step}`);
    });
    if (j.shots.length > 0) {
      lines.push('');
      for (const s of j.shots) {
        lines.push(`![${s.caption}](images/${s.shot}.png)`, '');
      }
    }
  }

  return `${lines.join('\n').trimEnd()}\n`;
}

/** Renders the top-level `docs/cujs/README.md` index linking all domain guides and scripts 1:1. */
export function renderCujIndexMarkdown(suites: readonly CujDomainSuiteDoc[]): string {
  const totalJourneys = suites.reduce((acc, s) => acc + s.journeys.length, 0);
  const totalShots = suites.reduce(
    (acc, s) => acc + s.journeys.reduce((sum, j) => sum + j.shots.length, 0),
    0,
  );
  const firstId = suites[0]?.journeys[0]?.id ?? 'CUJ-1';
  const lastSuite = suites[suites.length - 1];
  const lastId = lastSuite?.journeys[lastSuite.journeys.length - 1]?.id ?? firstId;

  const lines: string[] = [
    GENERATED_HEADER,
    '',
    `# StageManifest Critical User Journeys (${firstId} – ${lastId})`,
    '',
    `Reproducible end-to-end **mutating** verification and visual walkthrough of all **${totalJourneys}** Critical User Journeys (**${totalShots}** Retina screenshots). Each domain guide below is generated directly from its co-located Playwright runner in \`docs/scripts/\` so descriptions, shot lists, and assertions stay 1:1 synchronized.`,
    '',
    'Regenerate all Retina screenshots and Markdown guides locally at any time (`docs/cujs/images/` is gitignored):',
    '',
    '```bash',
    'npm run build:app && npm run docs:cujs',
    '```',
    '',
    'To re-render only the Markdown guides after editing journey prose (without launching Playwright):',
    '',
    '```bash',
    'npm run docs:cujs:render',
    '```',
    '',
    '## Domain Suites (1:1 Guide ↔ Script Map)',
    '',
    '| Domain Guide | Journeys | Screenshots | Executable Script |',
    '| --- | --- | ---: | --- |',
  ];

  for (const s of suites) {
    const ids =
      s.journeys.length === 1
        ? s.journeys[0]!.id
        : `${s.journeys[0]!.id} – ${s.journeys[s.journeys.length - 1]!.id}`;
    const shots = s.journeys.reduce((sum, j) => sum + j.shots.length, 0);
    lines.push(
      `| [${s.title}](${s.slug}.md) | ${ids} | ${shots} | [\`${s.scriptPath}\`](../../${s.scriptPath}) |`,
    );
  }

  lines.push(
    '',
    '## Journey Directory',
    '',
  );

  for (const s of suites) {
    lines.push(`### [${s.title}](${s.slug}.md)`, '');
    for (const j of s.journeys) {
      lines.push(`- **${j.id}** — ${j.title} (${j.routes}) · ${j.shots.length} ${j.shots.length === 1 ? 'shot' : 'shots'}`);
    }
    lines.push('');
  }

  lines.push(
    '> **Non-Visual Automated Coverage:** Offline `401` cache preservation, cold-offline launch hydration, and offline pinned patch-sheet hydration are verified in `@stagemanifest/state` unit tests; multi-hop routing, rollup peak math, changeover diffing, spec migration/hygiene auditing, RF overlap math, and hardware validation invariants are verified in `@stagemanifest/core` unit tests; and server-side RBAC, attachment security, taxonomy/catalog, bulk deletion, enrichment, share links, event lifecycle, and event patch/stage-plot API invariants are verified in `@stagemanifest/server` integration tests.',
    '',
  );

  return `${lines.join('\n').trimEnd()}\n`;
}

/** Writes `docs/cujs/README.md` and every `docs/cujs/<slug>.md` file cleanly. */
export function writeCujDocs(suites: readonly CujDomainSuiteDoc[], docsDir: string): void {
  fs.mkdirSync(docsDir, { recursive: true });
  fs.writeFileSync(path.join(docsDir, 'README.md'), renderCujIndexMarkdown(suites), 'utf8');
  for (const suite of suites) {
    fs.writeFileSync(
      path.join(docsDir, `${suite.slug}.md`),
      renderCujSuiteMarkdown(suite),
      'utf8',
    );
  }
}
