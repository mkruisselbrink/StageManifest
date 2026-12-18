// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Exports StageManifest event speakers into a complete, valid `.wss-project.json`
 * bundle using the golden `ProjectScene` template. Only exports models with an attached
 * `.wss-speaker.json` (embedded verbatim preserving its `id`) or a mapped `builtin-*` ID.
 */

import type { ItemModel } from '../types/catalog.js';
import type { StageEvent } from '../types/events.js';
import { createGoldenWssProjectTemplate } from 'stagebus/contracts/wss';
import type {
  WssPointSource,
  WssProjectBundle,
  WssSpeakerJson,
  WssSubArray,
} from 'stagebus/contracts/wss';

/** One speaker model + quantity selected on an event for WSS export. */
export interface EventSpeakerExportItem {
  readonly model: ItemModel;
  readonly quantity: number;
  readonly attachedSpeaker: WssSpeakerJson | null;
}

/** Skipped speaker model reported back to the export preview UI. */
export interface SkippedExportSpeaker {
  readonly modelId: string;
  readonly modelName: string;
  readonly quantity: number;
  readonly reason: 'no_acoustic_data' | 'monitor_excluded';
}

/** Output of `buildWssProjectFromEvent`. */
export interface WssProjectExportResult {
  readonly bundle: WssProjectBundle;
  readonly json: string;
  readonly skippedSpeakers: readonly SkippedExportSpeaker[];
}

/** Options controlling WSS project export placement. */
export interface WssProjectExportOptions {
  readonly includeMonitors?: boolean;
  readonly exportedAtIso: string;
}

/**
 * Builds a complete, valid `wss-project-v1` bundle from an event's speaker items.
 */
export function buildWssProjectFromEvent(
  event: Pick<StageEvent, 'id' | 'name'>,
  speakerItems: readonly EventSpeakerExportItem[],
  options: WssProjectExportOptions,
): WssProjectExportResult {
  const base = createGoldenWssProjectTemplate(
    `proj-sm-${event.id}`,
    event.name,
    options.exportedAtIso,
  );

  const customSpeakersById = new Map<string, WssSpeakerJson>();
  const pointSources: WssPointSource[] = [];
  const subArrays: WssSubArray[] = [];
  const skippedSpeakers: SkippedExportSpeaker[] = [];

  let psCounter = 1;
  let subCounter = 1;

  for (const item of speakerItems) {
    if (item.quantity <= 0) continue;

    if (item.model.specs.role === 'monitor' && !options.includeMonitors) {
      skippedSpeakers.push({
        modelId: item.model.id,
        modelName: item.model.name,
        quantity: item.quantity,
        reason: 'monitor_excluded',
      });
      continue;
    }

    let speakerId: string | null = null;
    if (item.attachedSpeaker) {
      speakerId = item.attachedSpeaker.id;
      customSpeakersById.set(speakerId, item.attachedSpeaker);
    } else if (item.model.wssBuiltinSpeakerId) {
      speakerId = item.model.wssBuiltinSpeakerId;
    }

    if (!speakerId) {
      skippedSpeakers.push({
        modelId: item.model.id,
        modelName: item.model.name,
        quantity: item.quantity,
        reason: 'no_acoustic_data',
      });
      continue;
    }

    const isSub =
      item.model.specs.role === 'sub' ||
      item.attachedSpeaker?.category === 'subwoofer' ||
      speakerId.includes('-sub-');

    if (isSub) {
      const boxCount = Math.max(1, Math.min(24, Math.round(item.quantity)));
      subArrays.push({
        id: `sa-sm-${subCounter++}`,
        name: item.model.name,
        speakerId,
        dspGroupId: 'grp-subs',
        mode: 'broadside',
        boxCount,
        origin: { x: 0.2, y: 0, z: 0.35 },
        azimuthDeg: 0,
        spacingM: 1.4,
        cardioidDepthOffsetM: 0.75,
        tuningFrequencyHz: 63,
        arcAngleDeg: 0,
        muted: false,
      });
    } else {
      const isFill = item.model.specs.role === 'fill';
      const dspGroupId = isFill ? 'grp-fills' : 'grp-mains';
      const pairs = Math.floor(item.quantity / 2);
      const remainder = item.quantity % 2;

      for (let p = 0; p < pairs; p++) {
        pointSources.push({
          id: `ps-sm-${psCounter++}`,
          name: `${item.model.name} L/R ${p + 1}`,
          speakerId,
          dspGroupId,
          position: { x: isFill ? 0.6 : 0.4, y: isFill ? 2.2 + p : 4.5 + p, z: isFill ? 1.1 : 3.5 },
          orientation: { azimuthDeg: isFill ? -6 : -12, tiltDeg: isFill ? -4 : -10, rollDeg: 0 },
          mirrorLeftRight: true,
          trimGainDb: 0,
          trimDelayMs: 0,
          invertPolarity: false,
          muted: false,
        });
      }

      if (remainder === 1) {
        pointSources.push({
          id: `ps-sm-${psCounter++}`,
          name: `${item.model.name} Center`,
          speakerId,
          dspGroupId,
          position: { x: 0.4, y: 0, z: isFill ? 1.1 : 3.5 },
          orientation: { azimuthDeg: 0, tiltDeg: -10, rollDeg: 0 },
          mirrorLeftRight: false,
          trimGainDb: 0,
          trimDelayMs: 0,
          invertPolarity: false,
          muted: false,
        });
      }
    }
  }

  const bundle: WssProjectBundle = {
    ...base,
    scene: {
      ...base.scene,
      pointSources,
      subArrays,
    },
    customSpeakers: Array.from(customSpeakersById.values()),
  };

  return {
    bundle,
    json: JSON.stringify(bundle, null, 2),
    skippedSpeakers,
  };
}
