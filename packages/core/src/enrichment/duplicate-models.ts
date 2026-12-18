// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Fuzzy duplicate-model matcher used when triaging proposed new catalog models. */

import type { ItemModel } from '../types/catalog.js';

/** Candidate existing catalog model returned when triaging a proposed new model creation. */
export interface DuplicateModelMatch {
  readonly modelId: string;
  readonly name: string;
  readonly modelNumber: string | null;
  readonly categoryId: string;
  readonly manufacturerId: string | null;
  readonly score: number;
  readonly reason: string;
}

function compactNorm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function tokenize(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

/**
 * Identifies up to `limit` existing active catalog models that closely match a
 * proposed new model's name or model number (e.g., `"Shure SM-58"` ↔ `"Shure SM58"`).
 */
export function findPossibleDuplicateModels(
  proposedName: string,
  proposedModelNumber: string | null | undefined,
  models: readonly Pick<
    ItemModel,
    'id' | 'name' | 'modelNumber' | 'categoryId' | 'manufacturerId' | 'archivedAt'
  >[],
  limit = 5,
): DuplicateModelMatch[] {
  const normName = compactNorm(proposedName);
  const normNum = proposedModelNumber ? compactNorm(proposedModelNumber) : '';
  const propTokens = new Set(tokenize(proposedName));
  if (!normName && !normNum) return [];

  const matches: DuplicateModelMatch[] = [];
  for (const m of models) {
    if (m.archivedAt !== null) continue;
    const mNormName = compactNorm(m.name);
    const mNormNum = m.modelNumber ? compactNorm(m.modelNumber) : '';

    let score = 0;
    let reason = '';

    if (normName && mNormName === normName) {
      score = 100;
      reason = 'Exact name match';
    } else if (normNum && normNum.length >= 3 && mNormNum && mNormNum === normNum) {
      score = 95;
      reason = 'Exact model number match';
    } else if (
      normNum &&
      normNum.length >= 3 &&
      (mNormName.includes(normNum) || (mNormNum && normName.includes(mNormNum)))
    ) {
      score = 85;
      reason = 'Model number appears in name';
    } else if (
      normName.length >= 4 &&
      mNormName.length >= 4 &&
      (mNormName.includes(normName) || normName.includes(mNormName))
    ) {
      score = 75;
      reason = 'Name substring match';
    } else if (propTokens.size >= 2) {
      const mTokens = tokenize(m.name);
      if (mTokens.length > 0) {
        let overlap = 0;
        for (const t of mTokens) {
          if (propTokens.has(t)) overlap += 1;
        }
        const ratio = overlap / Math.max(propTokens.size, mTokens.length);
        if (overlap >= 2 && ratio >= 0.5) {
          score = Math.round(50 + ratio * 30);
          reason = 'Similar name tokens';
        }
      }
    }

    if (score > 0) {
      matches.push({
        modelId: m.id,
        name: m.name,
        modelNumber: m.modelNumber,
        categoryId: m.categoryId,
        manufacturerId: m.manufacturerId,
        score,
        reason,
      });
    }
  }

  return matches.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, limit);
}
