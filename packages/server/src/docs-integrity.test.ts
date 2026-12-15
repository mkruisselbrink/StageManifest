// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Verifies every image referenced in StageManifest documentation exists on disk with no orphans. */

import fs from 'node:fs';
import path from 'node:path';
import { validateDocsIntegrity } from 'stagebus/doc-tools';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../..');

function verifyDocImages(docRelPath: string, imagesDirRelPath: string, minImages: number): void {
  const docPath = path.join(REPO_ROOT, docRelPath);
  const imagesDir = path.join(REPO_ROOT, imagesDirRelPath);
  const content = fs.readFileSync(docPath, 'utf8');
  const matches = [...content.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)];
  expect(matches.length).toBeGreaterThanOrEqual(minImages);

  const referenced = new Set<string>();
  for (const m of matches) {
    const rel = m[1];
    const full = path.resolve(path.dirname(docPath), rel);
    expect(fs.existsSync(full), `Missing documentation image in ${docRelPath}: ${rel}`).toBe(true);
    expect(fs.statSync(full).size, `Empty image file in ${docRelPath}: ${rel}`).toBeGreaterThan(
      1000,
    );
    referenced.add(path.basename(full));
  }

  const onDisk = fs.readdirSync(imagesDir).filter((f) => f.endsWith('.png'));
  for (const png of onDisk) {
    expect(
      referenced.has(png),
      `Orphaned PNG in ${imagesDirRelPath} not linked from ${docRelPath}: ${png}`,
    ).toBe(true);
  }
}

describe('documentation integrity', () => {
  it('verifies all images linked from docs/user-guide.md exist with no orphans', () => {
    verifyDocImages('docs/user-guide.md', 'docs/images', 10);
  });

  it('verifies all images linked from docs/cujs/README.md exist with no orphans when generated locally', () => {
    const cujImagesDir = path.join(REPO_ROOT, 'docs/cujs/images');
    if (!fs.existsSync(cujImagesDir)) {
      return;
    }
    verifyDocImages('docs/cujs/README.md', 'docs/cujs/images', 60);
  });

  it('verifies all relative Markdown links across README.md and docs/ via stagebus/doc-tools', () => {
    expect(
      validateDocsIntegrity({
        rootDir: REPO_ROOT,
        ignoreDirs: ['node_modules', 'dist', '.git', 'coverage', 'cujs'],
      }),
    ).toEqual([]);
  });
});
