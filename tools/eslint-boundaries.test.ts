// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated ESLint boundary & invariant probe tests verifying that every §2.2
 * forbidden import, dynamic import, grab-bag filename, pure-element violation,
 * and zero-DOM global usage is rejected by `eslint.config.js`.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const eslint = new ESLint({ cwd: REPO_ROOT });

async function lintSnippet(relFilePath: string, code: string) {
  const results = await eslint.lintText(code, {
    filePath: path.resolve(REPO_ROOT, relFilePath),
  });
  return results[0]?.messages ?? [];
}

function header(body: string): string {
  return [
    '// Copyright (C) 2026 StageManifest Contributors',
    '// SPDX-License-Identifier: MIT',
    '',
    '/** Probe fixture. */',
    '',
    body,
    '',
  ].join('\n');
}

describe('ESLint boundary & architecture probes', () => {
  it('rejects depth-3 relative cross-feature imports', async () => {
    const msgs = await lintSnippet(
      'app/src/features/events/stage-plot/sub/probe.ts',
      header("import '../../../catalog/sm-catalog-view.js';"),
    );
    expect(msgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);
  });

  it('rejects routing/ importing features/ outside routes.ts', async () => {
    const msgs = await lintSnippet(
      'app/src/routing/probe.ts',
      header("import '../features/catalog/sm-catalog-view.js';"),
    );
    expect(msgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);
  });

  it('automatically isolates newly added feature folders under app/src/features/', async () => {
    const msgs = await lintSnippet(
      'app/src/features/probe-new/index.ts',
      header("import '../catalog/sm-catalog-view.js';"),
    );
    expect(msgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);
  });

  it('rejects *-helpers.ts and *-sections.ts grab-bag filenames', async () => {
    const helperMsgs = await lintSnippet(
      'app/src/lib/probe-helpers.ts',
      header('export const x = 1;'),
    );
    expect(helperMsgs.some((m) => m.ruleId === 'sbus/no-grab-bag-filenames')).toBe(true);

    const sectionMsgs = await lintSnippet(
      'app/src/shared/probe-sections.ts',
      header('export const y = 2;'),
    );
    expect(sectionMsgs.some((m) => m.ruleId === 'sbus/no-grab-bag-filenames')).toBe(true);
  });

  it("rejects bare '@stagemanifest/ui' barrel imports in app/src/", async () => {
    const msgs = await lintSnippet(
      'app/src/features/catalog/probe.ts',
      header(
        "import { baseControlStyles } from '@stagemanifest/ui';\nexport { baseControlStyles };",
      ),
    );
    expect(msgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);
  });

  it('rejects dynamic import() outside approved loader files', async () => {
    const msgs = await lintSnippet(
      'app/src/features/catalog/probe.ts',
      header("export async function load() { return import('./catalog-grid.js'); }"),
    );
    expect(msgs.some((m) => m.ruleId === 'no-restricted-syntax')).toBe(true);
  });

  it('rejects DOM/browser globals in packages/core/src/', async () => {
    const msgs = await lintSnippet(
      'packages/core/src/probe.ts',
      header(
        'export const x = window.location.href + document.title + (localStorage.getItem("k") ?? "");',
      ),
    );
    const ruleIds = new Set(msgs.map((m) => m.ruleId));
    expect(ruleIds.has('no-restricted-globals') || ruleIds.has('no-undef')).toBe(true);
  });

  it('rejects customElements.define() inside pure packages/ui/src/sm-*.ts modules', async () => {
    const msgs = await lintSnippet(
      'packages/ui/src/sm-probe.ts',
      header("export class SmProbe {}\ncustomElements.define('sm-probe', SmProbe as never);"),
    );
    expect(msgs.some((m) => m.ruleId === 'sbus/no-custom-element-define')).toBe(true);
  });

  it('isolates internal features/events/ subfolders such as patch/ -> stage-plot/', async () => {
    const msgs = await lintSnippet(
      'app/src/features/events/patch/probe.ts',
      header("import '../stage-plot/stage-plot-live.js';"),
    );
    expect(msgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);
  });

  it('allows valid scoped @stagemanifest/ui/styles and shared/ imports inside a feature', async () => {
    const msgs = await lintSnippet(
      'app/src/features/catalog/probe.ts',
      header(
        "import { baseControlStyles } from '@stagemanifest/ui/styles';\nimport '../../shared/sm-add-model-modal.js';\nexport { baseControlStyles };",
      ),
    );
    expect(msgs.filter((m) => m.severity === 2)).toEqual([]);
  });
});
