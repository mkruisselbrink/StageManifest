// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Parses `.wss-project.json` bundles into StageManifest speaker tallies (respecting
 * `pointSources`, `subArrays`, centerline `mirrorLeftRight` suppression, and `muted`)
 * and suggests catalog model matches.
 */

import { validateWssProjectV1 } from 'stagebus/contracts/wss/validate-project';
import type { ItemModel } from '../types/catalog.js';
import { WSS_BUILTIN_SPEAKERS, type WssSpeakerJson } from 'stagebus/contracts/wss';

/** Aggregated cabinet count and catalog match suggestion for one `speakerId` in a WSS project. */
export interface WssImportedSpeakerTally {
  readonly speakerId: string;
  readonly displayName: string;
  readonly manufacturer: string | null;
  readonly category: 'point-source' | 'subwoofer';
  readonly activeCount: number;
  readonly mutedCount: number;
  readonly suggestedModelId: string | null;
  readonly matchConfidence: 'exact_attachment' | 'exact_builtin' | 'fuzzy_name' | 'unmatched';
}

/** Parsed result of importing speakers from a `.wss-project.json` bundle. */
export interface WssProjectImportResult {
  readonly projectName: string;
  readonly speakers: readonly WssImportedSpeakerTally[];
}

function tokenizeName(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .split(/\s+/)
      .filter((t) => t.length >= 2),
  );
}

function tokenOverlapScore(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let hits = 0;
  for (const t of a) {
    if (b.has(t)) hits++;
  }
  return hits / Math.max(a.size, b.size);
}

/**
 * Parses `.wss-project.json` text, counts active & muted cabinets across `pointSources`
 * (doubling ONLY when `mirrorLeftRight && Math.abs(position.y) > 1e-3`) and `subArrays`
 * (`boxCount`), and matches them against StageManifest catalog models.
 */
export function parseWssProjectSpeakers(
  jsonText: string,
  catalogModels: readonly ItemModel[],
  attachedWssSpeakerIdByModelId: ReadonlyMap<string, string> = new Map(),
): WssProjectImportResult {
  const parsed = JSON.parse(jsonText) as unknown;
  const validation = validateWssProjectV1(parsed);
  if (!validation.valid) {
    const first = validation.issues[0];
    throw new Error(
      `Invalid .wss-project.json project bundle: ${first ? `${first.path} ${first.message}` : 'schema mismatch'}.`,
    );
  }
  const raw = validation.value;
  const scene = raw.scene;

  const customById = new Map<string, WssSpeakerJson>();
  for (const spk of raw.customSpeakers ?? []) {
    customById.set(spk.id, spk);
  }
  const builtinById = new Map(WSS_BUILTIN_SPEAKERS.map((b) => [b.id, b]));

  const tallyMap = new Map<
    string,
    { activeCount: number; mutedCount: number; fallbackCategory: 'point-source' | 'subwoofer' }
  >();

  const addCount = (
    speakerId: string,
    count: number,
    muted: boolean,
    fallbackCategory: 'point-source' | 'subwoofer',
  ) => {
    const entry = tallyMap.get(speakerId) ?? {
      activeCount: 0,
      mutedCount: 0,
      fallbackCategory,
    };
    if (muted) {
      entry.mutedCount += count;
    } else {
      entry.activeCount += count;
    }
    tallyMap.set(speakerId, entry);
  };

  for (const ps of scene.pointSources ?? []) {
    const isMirrored = ps.mirrorLeftRight === true && Math.abs(ps.position.y) > 1e-3;
    addCount(ps.speakerId, isMirrored ? 2 : 1, Boolean(ps.muted), 'point-source');
  }

  for (const sub of scene.subArrays ?? []) {
    const count = Math.max(1, Math.min(24, Math.round(sub.boxCount)));
    addCount(sub.speakerId, count, Boolean(sub.muted), 'subwoofer');
  }

  // Reverse index: attached wss speakerId -> StageManifest modelId
  const modelIdByAttachedSpeakerId = new Map<string, string>();
  for (const [modelId, wssSpeakerId] of attachedWssSpeakerIdByModelId.entries()) {
    modelIdByAttachedSpeakerId.set(wssSpeakerId, modelId);
  }

  const speakers: WssImportedSpeakerTally[] = [];

  for (const [speakerId, counts] of tallyMap.entries()) {
    const custom = customById.get(speakerId);
    const builtin = builtinById.get(speakerId);
    const displayName = custom?.name ?? builtin?.name ?? speakerId;
    const manufacturer = custom?.manufacturer ?? null;
    const category = custom?.category ?? builtin?.category ?? counts.fallbackCategory;

    let suggestedModelId: string | null = null;
    let matchConfidence: WssImportedSpeakerTally['matchConfidence'] = 'unmatched';

    const attachedMatch = modelIdByAttachedSpeakerId.get(speakerId);
    if (attachedMatch) {
      suggestedModelId = attachedMatch;
      matchConfidence = 'exact_attachment';
    } else {
      const builtinMatch = catalogModels.find(
        (m) => m.archivedAt === null && m.wssBuiltinSpeakerId === speakerId,
      );
      if (builtinMatch) {
        suggestedModelId = builtinMatch.id;
        matchConfidence = 'exact_builtin';
      } else {
        const targetTokens = tokenizeName(`${manufacturer ?? ''} ${displayName}`);
        let bestScore = 0;
        let bestId: string | null = null;
        for (const m of catalogModels) {
          if (m.archivedAt !== null) continue;
          const score = tokenOverlapScore(
            targetTokens,
            tokenizeName(`${m.name} ${m.modelNumber ?? ''}`),
          );
          if (score > bestScore) {
            bestScore = score;
            bestId = m.id;
          }
        }
        if (bestId && bestScore >= 0.4) {
          suggestedModelId = bestId;
          matchConfidence = 'fuzzy_name';
        }
      }
    }

    speakers.push({
      speakerId,
      displayName,
      manufacturer,
      category,
      activeCount: counts.activeCount,
      mutedCount: counts.mutedCount,
      suggestedModelId,
      matchConfidence,
    });
  }

  return {
    projectName: scene.name,
    speakers,
  };
}
