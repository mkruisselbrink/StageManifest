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
  it('rejects depth-3 and depth-4 relative cross-feature imports', async () => {
    const depth3Msgs = await lintSnippet(
      'app/src/features/events/stage-plot/sub/probe.ts',
      header("import '../../../catalog/sm-catalog-view.js';"),
    );
    expect(depth3Msgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

    const depth4Msgs = await lintSnippet(
      'app/src/features/events/stage-plot/a/b/probe.ts',
      header("import '../../../../catalog/sm-catalog-view.js';"),
    );
    expect(depth4Msgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);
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

  it("rejects bare 'stagebus/ui' and 'stagebus/audio-ui' barrel imports in app/src/ and packages/ui/src/", async () => {
    const appMsgs = await lintSnippet(
      'app/src/features/catalog/probe.ts',
      header("import { SbusModal } from 'stagebus/ui';\nexport { SbusModal };"),
    );
    expect(appMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

    const uiMsgs = await lintSnippet(
      'packages/ui/src/sm-probe.ts',
      header("import { SbusAudioMeter } from 'stagebus/audio-ui';\nexport { SbusAudioMeter };"),
    );
    expect(uiMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);
  });

  it('rejects dynamic import() outside approved loader files', async () => {
    const msgs = await lintSnippet(
      'app/src/features/catalog/probe.ts',
      header("export async function load() { return import('./catalog-grid.js'); }"),
    );
    expect(msgs.some((m) => m.ruleId === 'no-restricted-syntax')).toBe(true);
  });

  it('rejects DOM/browser globals in packages/core/src/, packages/state/src/, and packages/server/src/', async () => {
    for (const file of [
      'packages/core/src/probe.ts',
      'packages/state/src/probe.ts',
      'packages/server/src/probe.ts',
    ]) {
      const msgs = await lintSnippet(
        file,
        header(
          'export const x = window.location.href + document.title + (localStorage.getItem("k") ?? "");',
        ),
      );
      const ruleIds = new Set(msgs.map((m) => m.ruleId));
      expect(ruleIds.has('no-restricted-globals') || ruleIds.has('no-undef')).toBe(true);
    }
  });

  it('rejects customElements.define() inside pure packages/ui/src/sm-*.ts modules', async () => {
    const msgs = await lintSnippet(
      'packages/ui/src/sm-probe.ts',
      header("export class SmProbe {}\ncustomElements.define('sm-probe', SmProbe as never);"),
    );
    expect(msgs.some((m) => m.ruleId === 'sbus/no-custom-element-define')).toBe(true);
  });

  it('isolates internal features/events/ subfolders in both directions (patch/ <-> stage-plot/)', async () => {
    const forwardMsgs = await lintSnippet(
      'app/src/features/events/patch/probe.ts',
      header("import '../stage-plot/stage-plot-live.js';"),
    );
    expect(forwardMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

    const reverseMsgs = await lintSnippet(
      'app/src/features/events/stage-plot/probe.ts',
      header("import '../patch/event-patch-mappers.js';"),
    );
    expect(reverseMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);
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

  it('rejects <pkg>/* subpath imports across every restricted package boundary', async () => {
    const cases: ReadonlyArray<readonly [string, string]> = [
      [
        'packages/state/src/probe.ts',
        "import { registerServiceWorker } from '@stagemanifest/pwa/client';\nexport { registerServiceWorker };",
      ],
      [
        'packages/state/src/probe.ts',
        "import { baseControlStyles } from '@stagemanifest/ui/styles';\nexport { baseControlStyles };",
      ],
      [
        'packages/server/src/probe.ts',
        "import { baseControlStyles } from '@stagemanifest/ui/styles';\nexport { baseControlStyles };",
      ],
      [
        'packages/mcp/src/probe.ts',
        "import { openDb } from '@stagemanifest/server/db';\nexport { openDb };",
      ],
      [
        'app/src/features/catalog/probe.ts',
        "import { FIELD_MAPS } from '@stagemanifest/snipeit-import/field-maps';\nexport { FIELD_MAPS };",
      ],
      [
        'packages/snipeit-import/src/probe.ts',
        "import { AppStateStore } from '@stagemanifest/state/store';\nexport { AppStateStore };",
      ],
      [
        'packages/ui/src/sm-probe.ts',
        "import { openDb } from '@stagemanifest/server/db';\nexport { openDb };",
      ],
    ];
    for (const [file, code] of cases) {
      const msgs = await lintSnippet(file, header(code));
      expect(
        msgs.some((m) => m.ruleId === 'sbus/import-boundaries'),
        `Expected sbus/import-boundaries for ${file}: ${code}`,
      ).toBe(true);
    }
  });

  it("rejects 'stagebus/ui/all' and 'stagebus/audio-ui/all' across app/ and packages/", async () => {
    const cases: ReadonlyArray<readonly [string, string]> = [
      ['app/src/features/catalog/probe.ts', "import 'stagebus/ui/all';"],
      ['app/src/features/catalog/probe.ts', "import 'stagebus/audio-ui/all';"],
      ['packages/ui/src/sm-probe.ts', "import 'stagebus/ui/all';"],
      ['packages/ui/src/sm-probe.ts', "import 'stagebus/audio-ui/all';"],
      ['packages/core/src/probe.ts', "import 'stagebus/ui/all';"],
    ];
    for (const [file, code] of cases) {
      const msgs = await lintSnippet(file, header(code));
      expect(
        msgs.some((m) => m.ruleId === 'sbus/import-boundaries'),
        `Expected sbus/import-boundaries for ${file}: ${code}`,
      ).toBe(true);
    }
  });

  it('rejects packages/ui/src/ importing packages/ui/src/define/* while allowing define/ siblings', async () => {
    const pureMsgs = await lintSnippet(
      'packages/ui/src/sm-probe.ts',
      header("import './define/sm-modal.js';"),
    );
    expect(pureMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

    const nestedPureMsgs = await lintSnippet(
      'packages/ui/src/nested/sm-probe.ts',
      header("import '../define/sm-modal.js';"),
    );
    expect(nestedPureMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

    const defineSiblingMsgs = await lintSnippet(
      'packages/ui/src/define/sm-probe.ts',
      header(
        "import { SmModal } from '../sm-modal.js';\nimport './sm-toast.js';\nexport { SmModal };",
      ),
    );
    expect(defineSiblingMsgs.filter((m) => m.severity === 2)).toEqual([]);
  });

  it('enforces pureElementFiles on nested packages/ui/src/**/*.ts including customElements aliasing', async () => {
    const defineMsgs = await lintSnippet(
      'packages/ui/src/nested/sm-probe.ts',
      header(
        "export class SmNestedProbe {}\ncustomElements.define('sm-nested-probe', SmNestedProbe as never);",
      ),
    );
    expect(defineMsgs.some((m) => m.ruleId === 'sbus/no-custom-element-define')).toBe(true);

    const aliasMsgs = await lintSnippet(
      'packages/ui/src/nested/sm-probe.ts',
      header('export const ce = customElements;'),
    );
    expect(aliasMsgs.some((m) => m.ruleId === 'sbus/no-custom-element-define')).toBe(true);

    const getMsgs = await lintSnippet(
      'packages/ui/src/nested/sm-probe.ts',
      header("export const hasEl = () => Boolean(customElements.get('sm-modal'));"),
    );
    expect(getMsgs.filter((m) => m.severity === 2)).toEqual([]);
  });

  it('enforces lazy boundaries on root app/src/features/events/*.ts modules', async () => {
    for (const target of [
      './patch/event-patch-mappers.js',
      './stage-plot/stage-plot-live.js',
      './pack/event-pack-planned.js',
      './print/sm-event-pack-sheet.js',
    ]) {
      const msgs = await lintSnippet(
        'app/src/features/events/probe.ts',
        header(`import '${target}';`),
      );
      expect(
        msgs.some((m) => m.ruleId === 'sbus/import-boundaries'),
        `Expected sbus/import-boundaries for root events/ importing ${target}`,
      ).toBe(true);
    }
  });

  it('routes packages/pwa/src/sw*.ts to workerFiles (allows navigator, bans document and globalThis.document)', async () => {
    const okMsgs = await lintSnippet(
      'packages/pwa/src/sw-probe.ts',
      header('export const online = typeof navigator !== "undefined" ? navigator.onLine : true;'),
    );
    expect(okMsgs.filter((m) => m.severity === 2)).toEqual([]);

    const docMsgs = await lintSnippet(
      'packages/pwa/src/sw-probe.ts',
      header('export const t = document.title;'),
    );
    const docRules = new Set(docMsgs.map((m) => m.ruleId));
    expect(docRules.has('no-restricted-globals') || docRules.has('no-undef')).toBe(true);

    const propMsgs = await lintSnippet(
      'packages/pwa/src/sw-probe.ts',
      header('export const d = globalThis.document;'),
    );
    expect(propMsgs.some((m) => m.ruleId === 'no-restricted-properties')).toBe(true);
  });

  it('rejects globalThis.window property access, import.meta.glob, and new URL(..., import.meta.url)', async () => {
    const propMsgs = await lintSnippet(
      'packages/core/src/probe.ts',
      header('export const w = globalThis.window;'),
    );
    expect(propMsgs.some((m) => m.ruleId === 'no-restricted-properties')).toBe(true);

    const globMsgs = await lintSnippet(
      'app/src/features/catalog/probe.ts',
      header("export const mods = import.meta.glob('./*.ts');"),
    );
    expect(globMsgs.some((m) => m.ruleId === 'no-restricted-syntax')).toBe(true);

    const urlMsgs = await lintSnippet(
      'app/src/features/catalog/probe.ts',
      header("export const u = new URL('../assets/sm-assets-view.js', import.meta.url);"),
    );
    expect(
      urlMsgs.some(
        (m) => m.ruleId === 'no-restricted-syntax' || m.ruleId === 'sbus/import-boundaries',
      ),
    ).toBe(true);
  });

  it('keeps rootDir boundary enforcement active when ESLint runs from a nested package cwd', async () => {
    const nestedEslint = new ESLint({ cwd: path.resolve(REPO_ROOT, 'app') });
    const results = await nestedEslint.lintText(
      header(
        "import '../assets/sm-assets-view.js';\nimport { openDb } from '@stagemanifest/server/db';\nexport { openDb };",
      ),
      { filePath: path.resolve(REPO_ROOT, 'app/src/features/catalog/probe.ts') },
    );
    const msgs = results[0]?.messages ?? [];
    expect(msgs.filter((m) => m.ruleId === 'sbus/import-boundaries').length).toBeGreaterThanOrEqual(
      2,
    );
  });
});
