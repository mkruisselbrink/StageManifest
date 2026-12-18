// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * CAT Box ↔ CAT Tails pairing helpers using channel capability inversion,
 * ordered connector sequences, and explicit gender codes (`FFMM` ↔ `MMFF`, `FFFF` ↔ `MMMM`).
 */

import type { ItemModel } from '../types/catalog.js';
import { getDeviceChannelCapabilities } from './routing.js';
import type { EventPatchDevice } from './types.js';

const NETWORK_CONNS = new Set(['ethercon-f', 'ethercon-m', 'rj45-f', 'rj45-m']);

/** Returns true if `model` is a stage-end CAT Box (chassis/non-flying network trunk breakout). */
export function isCatBoxModel(model: ItemModel | undefined): boolean {
  if (!model) return false;
  const caps = getDeviceChannelCapabilities({ role: 'subsnake' } as EventPatchDevice, model);
  return caps.isTrunkLinkDevice && caps.upstreamTrunkSignal === 'audio-analog-cat';
}

/** Returns true if `model` is a console-end flying CAT Tails fanout. */
export function isCatTailsModel(model: ItemModel | undefined): boolean {
  if (!model) return false;
  const caps = getDeviceChannelCapabilities({ role: 'subsnake' } as EventPatchDevice, model);
  return caps.hasFixedBuiltInTrunk && caps.upstreamTrunkSignal === 'audio-analog-cat';
}

function invertGenderCode(code: string): string {
  return code
    .toUpperCase()
    .split('')
    .map((ch) => (ch === 'F' ? 'M' : ch === 'M' ? 'F' : ch))
    .join('');
}

function extractExplicitGenderCode(model: ItemModel): string | null {
  const text = `${model.name} ${model.modelNumber}`;
  const match = text.match(/\b([FM]{3,8})\b/);
  return match ? match[1]!.toUpperCase() : null;
}

function extractOrderedConnectorGenderSeq(model: ItemModel): string | null {
  const inter = model.specs.interconnect;
  if (!inter) return null;
  const aNet = inter.endA.connectors.some((c) => NETWORK_CONNS.has(c.connectorType));
  const bNet = inter.endB.connectors.some((c) => NETWORK_CONNS.has(c.connectorType));
  const audioEnd = aNet && !bNet ? inter.endB : bNet && !aNet ? inter.endA : null;
  if (!audioEnd) return null;
  let seq = '';
  for (const c of audioEnd.connectors) {
    const ch = /(?:^|-|\d)f$/i.test(c.connectorType)
      ? 'F'
      : /(?:^|-|\d)m$/i.test(c.connectorType)
        ? 'M'
        : '';
    if (!ch) return null;
    seq += ch.repeat(c.count);
  }
  return seq.length > 0 ? seq : null;
}

/**
 * Finds the best matching console-end CAT Tails model for `boxModel`, preferring:
 * 1. Exact inverted explicit gender code (e.g. `FFMM` Box → `MMFF` Tails),
 * 2. Exact inverted ordered connector sequence (e.g. `2× XLR-3F, 2× XLR-3M` → `2× XLR-3M, 2× XLR-3F`),
 * 3. Matching `(maxInputs, maxOutputs)` channel counts,
 * while deprioritizing same-order gender codes (e.g. `FFMM` Box paired with `FFMM` Tails).
 */
export function findMatchingCatTailsModel(
  boxModel: ItemModel,
  models: readonly ItemModel[],
): ItemModel | undefined {
  const boxCaps = getDeviceChannelCapabilities({ role: 'subsnake' } as EventPatchDevice, boxModel);
  const boxCode = extractExplicitGenderCode(boxModel);
  const expectedTailsCode = boxCode ? invertGenderCode(boxCode) : null;
  const boxSeq = extractOrderedConnectorGenderSeq(boxModel);
  const expectedTailsSeq = boxSeq ? invertGenderCode(boxSeq) : null;

  const tails = models.filter((m) => m.archivedAt === null && isCatTailsModel(m));
  if (tails.length === 0) return undefined;

  const scoreCandidate = (m: ItemModel): number => {
    let score = 0;
    const c = getDeviceChannelCapabilities({ role: 'subsnake' } as EventPatchDevice, m);
    if (c.maxInputs === boxCaps.maxInputs && c.maxOutputs === boxCaps.maxOutputs) {
      score += 10;
    }
    const tailsCode = extractExplicitGenderCode(m);
    if (expectedTailsCode && tailsCode) {
      if (tailsCode === expectedTailsCode) score += 100;
      else if (tailsCode === boxCode) score -= 50;
    }
    const tailsSeq = extractOrderedConnectorGenderSeq(m);
    if (expectedTailsSeq && tailsSeq) {
      if (tailsSeq === expectedTailsSeq) score += 40;
      else if (tailsSeq === boxSeq) score -= 20;
    }
    return score;
  };

  let best = tails[0]!;
  let bestScore = scoreCandidate(best);
  for (let i = 1; i < tails.length; i += 1) {
    const candidate = tails[i]!;
    const s = scoreCandidate(candidate);
    if (s > bestScore) {
      best = candidate;
      bestScore = s;
    }
  }
  return best;
}
