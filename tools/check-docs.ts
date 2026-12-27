// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Validates relative Markdown links and image references across `README.md` and `docs/`
 * using `stagebus/doc-tools` (`validateDocsIntegrity`).
 */

import path from 'node:path';
import { validateDocsIntegrity } from 'stagebus/doc-tools';

const rootDir = path.resolve(import.meta.dirname, '..');
const issues = validateDocsIntegrity({
  rootDir,
  ignoreDirs: ['node_modules', 'dist', '.git', 'coverage', 'cujs'],
  manifestPath: 'app/public/manifest.webmanifest',
  publicDir: 'app/public',
  validateAnchors: true,
});

if (issues.length > 0) {
  for (const issue of issues) {
    console.error(`[${issue.kind}] ${issue.message}`);
  }
  process.exit(1);
}

console.log('Docs integrity check passed (0 broken relative links or images).');
