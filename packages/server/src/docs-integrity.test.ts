// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Verifies every image referenced in StageManifest documentation exists on disk. */

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../..');

describe('documentation integrity', () => {
  it('verifies all images linked from docs/user-guide.md exist on disk', () => {
    const guidePath = path.join(REPO_ROOT, 'docs/user-guide.md');
    const content = fs.readFileSync(guidePath, 'utf8');
    const matches = [...content.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)];
    expect(matches.length).toBeGreaterThanOrEqual(5);

    for (const m of matches) {
      const rel = m[1];
      const full = path.resolve(path.dirname(guidePath), rel);
      expect(fs.existsSync(full), `Missing documentation image: ${rel}`).toBe(true);
      expect(fs.statSync(full).size, `Empty image file: ${rel}`).toBeGreaterThan(1000);
    }
  });
});
