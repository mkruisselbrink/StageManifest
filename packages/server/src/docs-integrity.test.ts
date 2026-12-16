// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Verifies every image referenced in StageManifest documentation exists on disk with no orphans. */

import fs from 'node:fs';
import path from 'node:path';
import { validateDocsIntegrity } from 'stagebus/doc-tools';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../..');

function verifyDocImagesAcrossFiles(
  docRelPaths: readonly string[],
  imagesDirRelPath: string,
  minImages: number,
): void {
  const imagesDir = path.join(REPO_ROOT, imagesDirRelPath);
  const referenced = new Set<string>();
  let totalMatches = 0;

  for (const docRelPath of docRelPaths) {
    const docPath = path.join(REPO_ROOT, docRelPath);
    const content = fs.readFileSync(docPath, 'utf8');
    const matches = [...content.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)];
    totalMatches += matches.length;
    for (const m of matches) {
      const rel = m[1];
      const full = path.resolve(path.dirname(docPath), rel);
      expect(fs.existsSync(full), `Missing documentation image in ${docRelPath}: ${rel}`).toBe(
        true,
      );
      expect(fs.statSync(full).size, `Empty image file in ${docRelPath}: ${rel}`).toBeGreaterThan(
        1000,
      );
      referenced.add(path.basename(full));
    }
  }

  expect(totalMatches).toBeGreaterThanOrEqual(minImages);

  const onDisk = fs.readdirSync(imagesDir).filter((f) => f.endsWith('.png'));
  for (const png of onDisk) {
    expect(
      referenced.has(png),
      `Orphaned PNG in ${imagesDirRelPath} not linked from ${docRelPaths.join(', ')}: ${png}`,
    ).toBe(true);
  }
}

describe('documentation integrity', () => {
  it('verifies all images linked from docs/user-guide.md exist with no orphans', () => {
    verifyDocImagesAcrossFiles(['docs/user-guide.md'], 'docs/images', 10);
  });

  it('verifies all images linked across docs/cujs/*.md exist with no orphans when generated locally', () => {
    const cujDir = path.join(REPO_ROOT, 'docs/cujs');
    const cujImagesDir = path.join(cujDir, 'images');
    if (!fs.existsSync(cujImagesDir)) {
      return;
    }
    const cujDocs = fs
      .readdirSync(cujDir)
      .filter((f) => f.endsWith('.md'))
      .map((f) => `docs/cujs/${f}`);
    expect(cujDocs.length).toBeGreaterThanOrEqual(2);
    verifyDocImagesAcrossFiles(cujDocs, 'docs/cujs/images', 60);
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
