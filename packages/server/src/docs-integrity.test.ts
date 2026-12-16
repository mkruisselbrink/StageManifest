// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Verifies every image referenced in StageManifest documentation exists on disk with no orphans. */

import fs from 'node:fs';
import path from 'node:path';
import { validateDocImagesAcrossFiles, validateDocsIntegrity } from 'stagebus/doc-tools';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../..');

describe('documentation integrity', () => {
  it('verifies all images linked from docs/user-guide.md exist with no orphans', () => {
    expect(
      validateDocImagesAcrossFiles({
        rootDir: REPO_ROOT,
        docFiles: ['docs/user-guide.md'],
        imagesDir: 'docs/images',
        minImages: 10,
        validatePngHeader: true,
        minWidth: 320,
        minHeight: 200,
      }),
    ).toEqual([]);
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
    expect(
      validateDocImagesAcrossFiles({
        rootDir: REPO_ROOT,
        docFiles: cujDocs,
        imagesDir: 'docs/cujs/images',
        minImages: 60,
        validatePngHeader: true,
        minWidth: 320,
        minHeight: 200,
      }),
    ).toEqual([]);
  });

  it('verifies all relative Markdown links across README.md and docs/ via stagebus/doc-tools', () => {
    expect(
      validateDocsIntegrity({
        rootDir: REPO_ROOT,
        ignoreDirs: ['node_modules', 'dist', '.git', 'coverage', 'cujs'],
        validateAnchors: true,
      }),
    ).toEqual([]);
  });
});
