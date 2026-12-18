// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Kit-based CAT Box ↔ CAT Tails pairing helpers for Event Patch Lists.
 */

import type { ItemModel, Kit, KitItem } from '../types/catalog.js';
import { getDeviceChannelCapabilities } from './routing.js';
import type { EventPatchDevice } from './types.js';

/** Kit-defined CAT Box ↔ CAT Tails pairing result (including optional pinned tails unit). */
export interface CatTailsKitMatch {
  readonly tailsModel: ItemModel;
  readonly pinnedUnitId: string | null;
  readonly kitName: string;
}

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

/**
 * Finds a companion CAT Tails model (and optional pinned serialized unit) defined in a
 * reusable Kit alongside `boxModelId` (prioritizing a kit that pins `boxUnitId`).
 */
export function findKitPairedCatTails(
  boxModelId: string,
  boxUnitId: string | null,
  models: readonly ItemModel[],
  kits: readonly Kit[],
  kitItems: readonly KitItem[],
): CatTailsKitMatch | null {
  if (!boxModelId || kits.length === 0 || kitItems.length === 0) return null;
  const modelById = new Map(models.filter((m) => m.archivedAt === null).map((m) => [m.id, m]));
  const itemsByKit = new Map<string, KitItem[]>();
  for (const item of kitItems) {
    const list = itemsByKit.get(item.kitId);
    if (list) list.push(item);
    else itemsByKit.set(item.kitId, [item]);
  }

  let fallbackMatch: CatTailsKitMatch | null = null;
  for (const kit of kits) {
    const items = itemsByKit.get(kit.id);
    if (!items || items.length < 2) continue;
    const exactUnitBox = boxUnitId
      ? items.find((i) => i.modelId === boxModelId && i.pinnedUnitId === boxUnitId)
      : undefined;
    const modelBox = exactUnitBox ?? items.find((i) => i.modelId === boxModelId);
    if (!modelBox) continue;

    const tailsItem = items.find(
      (i) => i.id !== modelBox.id && isCatTailsModel(modelById.get(i.modelId)),
    );
    if (!tailsItem) continue;
    const tailsModel = modelById.get(tailsItem.modelId);
    if (!tailsModel) continue;

    const match: CatTailsKitMatch = {
      tailsModel,
      pinnedUnitId: tailsItem.pinnedUnitId ?? null,
      kitName: kit.name,
    };
    if (exactUnitBox) return match;
    if (!fallbackMatch) fallbackMatch = match;
  }
  return fallbackMatch;
}
