// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Multi-hop signal chain resolution, device channel/port capability inspection,
 * connector inference, and Two-Tier Cable Readiness requirement-kind mapping.
 */

import type { ItemModel } from '../types/catalog.js';
import { expandPortNames } from '../interconnect/ports.js';
import type {
  EventInputPatch,
  EventOutputPatch,
  EventPatchDevice,
  ResolvedPatchChain,
  ResolvedPatchHop,
} from './types.js';

const NETWORK_CONNECTORS = new Set(['ethercon-f', 'ethercon-m', 'rj45-f', 'rj45-m']);

/** Derived I/O capacities and representative connectors for one `EventPatchDevice`. */
export interface DeviceChannelCapabilities {
  readonly maxInputs: number | null;
  readonly maxOutputs: number | null;
  readonly inputPortLabels: readonly string[];
  readonly outputPortLabels: readonly string[];
  readonly stageInputConnector: string | null;
  readonly stageInputConnectors: readonly string[];
  readonly stageReturnConnector: string | null;
  readonly stageReturnConnectors: readonly string[];
  readonly upstreamTrunkConnector: string | null;
  readonly upstreamTrunkSignal: string | null;
  readonly isTrunkLinkDevice: boolean;
  /** True when the device connects upstream via built-in flying fanout/snake tails (no separate trunk cable). */
  readonly hasFixedBuiltInTrunk: boolean;
}

/** Inspects a patch device's catalog `ItemModel` to derive input/output channel counts and connectors. */
export function getDeviceChannelCapabilities(
  device: EventPatchDevice,
  model: ItemModel | undefined,
): DeviceChannelCapabilities {
  if (!model) {
    return {
      maxInputs: null,
      maxOutputs: null,
      inputPortLabels: [],
      outputPortLabels: [],
      stageInputConnector: null,
      stageInputConnectors: [],
      stageReturnConnector: null,
      stageReturnConnectors: [],
      upstreamTrunkConnector: null,
      upstreamTrunkSignal: null,
      isTrunkLinkDevice: false,
      hasFixedBuiltInTrunk: false,
    };
  }

  // 1. Subsnakes / CAT boxes / CAT tails described via InterconnectSpec
  const inter = model.specs.interconnect;
  if (inter && device.role !== 'mixer') {
    const aNet = inter.endA.connectors.some((c) => NETWORK_CONNECTORS.has(c.connectorType));
    const bNet = inter.endB.connectors.some((c) => NETWORK_CONNECTORS.has(c.connectorType));
    const stageEnd =
      inter.endA.form === 'chassis' && !aNet
        ? inter.endA
        : inter.endB.form === 'chassis' && !bNet
          ? inter.endB
          : aNet && !bNet
            ? inter.endB
            : bNet && !aNet
              ? inter.endA
              : inter.endA;
    const trunkEnd = stageEnd === inter.endA ? inter.endB : inter.endA;
    const trunkConn = trunkEnd.connectors[0]?.connectorType ?? null;
    const isNetworkTrunk = trunkConn !== null && NETWORK_CONNECTORS.has(trunkConn);
    // Console-end CAT Tails have flying XLR fanout plugs on the non-network end:
    // flying `xlr-3m` plugs carry sends INTO a mixer (`xlr-3f`), while flying `xlr-3f` carry returns.
    const isFlyingCatTails = isNetworkTrunk && stageEnd.form === 'flying';

    let sendCount = 0;
    let returnCount = 0;
    const stageInSet = new Set<string>();
    const stageRetSet = new Set<string>();

    for (const c of stageEnd.connectors) {
      if (isFlyingCatTails) {
        if (c.connectorType === 'xlr-3m' || c.connectorType.endsWith('-m')) {
          sendCount += c.count;
          stageInSet.add(trunkConn ?? 'ethercon-f');
        } else {
          returnCount += c.count;
          stageRetSet.add(trunkConn ?? 'ethercon-f');
        }
      } else if (c.connectorType === 'xlr-3f' || c.connectorType === 'xlr-combo-f') {
        sendCount += c.count;
        stageInSet.add(c.connectorType);
      } else if (c.connectorType === 'xlr-3m') {
        returnCount += c.count;
        stageRetSet.add(c.connectorType);
      } else if (c.connectorType.endsWith('-f')) {
        sendCount += c.count;
        stageInSet.add(c.connectorType);
      } else {
        returnCount += c.count;
        stageRetSet.add(c.connectorType);
      }
    }

    const trunkSig =
      inter.signalTypes.find(
        (s) =>
          s === 'audio-analog-cat' ||
          s === 'audio-digital-slink' ||
          s === 'audio-digital-dante' ||
          s === 'audio-digital-aes50' ||
          s === 'network-ethernet',
      ) ??
      inter.signalTypes[0] ??
      null;
    const stageInputConnectors = [...stageInSet];
    const stageReturnConnectors = [...stageRetSet];
    const hasBuiltInLength = (inter.lengthFt ?? 0) > 0 || (inter.lengthM ?? 0) > 0;
    const hasFixedBuiltInTrunk =
      isFlyingCatTails || (!isNetworkTrunk && hasBuiltInLength && trunkEnd.form === 'flying');

    return {
      maxInputs: sendCount > 0 ? sendCount : null,
      maxOutputs: returnCount > 0 ? returnCount : null,
      inputPortLabels: Array.from({ length: sendCount }, (_, i) => `Ch ${i + 1}`),
      outputPortLabels: Array.from({ length: returnCount }, (_, i) => `Ret ${i + 1}`),
      stageInputConnector: stageInputConnectors[0] ?? null,
      stageInputConnectors,
      stageReturnConnector: stageReturnConnectors[0] ?? null,
      stageReturnConnectors,
      upstreamTrunkConnector: trunkConn,
      upstreamTrunkSignal: trunkSig,
      isTrunkLinkDevice: isNetworkTrunk && !isFlyingCatTails && !hasBuiltInLength,
      hasFixedBuiltInTrunk,
    };
  }

  // 2. Mixers, audio interfaces, and digital stageboxes described via ports & specs
  const inPorts = model.ports.items.filter(
    (p) => p.direction === 'in' && p.signal !== 'power-ac' && p.signal !== 'power-dc',
  );
  const outPorts = model.ports.items.filter(
    (p) => p.direction === 'out' && p.signal !== 'power-ac' && p.signal !== 'power-dc',
  );
  const audioInPorts = inPorts.filter((p) => p.signal.startsWith('audio-'));
  const audioOutPorts = outPorts.filter((p) => p.signal.startsWith('audio-'));

  const inputPortLabels = (audioInPorts.length > 0 ? audioInPorts : inPorts).flatMap((p) =>
    expandPortNames(p),
  );
  const outputPortLabels = (audioOutPorts.length > 0 ? audioOutPorts : outPorts).flatMap((p) =>
    expandPortNames(p),
  );

  const specInputs =
    model.specs.monoInputs !== undefined || model.specs.stereoInputs !== undefined
      ? (model.specs.monoInputs ?? 0) + (model.specs.stereoInputs ?? 0) * 2
      : (model.specs.preampCount ?? null);
  const maxInputs =
    specInputs !== null
      ? Math.max(specInputs, inputPortLabels.length)
      : inputPortLabels.length > 0
        ? inputPortLabels.length
        : null;
  const maxOutputs =
    model.specs.outputCount !== undefined
      ? Math.max(model.specs.outputCount, outputPortLabels.length)
      : outputPortLabels.length > 0
        ? outputPortLabels.length
        : null;

  const trunkPort = model.ports.items.find((p) => NETWORK_CONNECTORS.has(p.connector));
  const stageInputConnectors = [
    ...new Set((audioInPorts.length > 0 ? audioInPorts : inPorts).map((p) => p.connector)),
  ];
  const stageReturnConnectors = [
    ...new Set((audioOutPorts.length > 0 ? audioOutPorts : outPorts).map((p) => p.connector)),
  ];
  return {
    maxInputs,
    maxOutputs,
    inputPortLabels,
    outputPortLabels,
    stageInputConnector: stageInputConnectors[0] ?? 'xlr-3f',
    stageInputConnectors: stageInputConnectors.length > 0 ? stageInputConnectors : ['xlr-3f'],
    stageReturnConnector: stageReturnConnectors[0] ?? 'xlr-3m',
    stageReturnConnectors: stageReturnConnectors.length > 0 ? stageReturnConnectors : ['xlr-3m'],
    upstreamTrunkConnector: trunkPort?.connector ?? null,
    upstreamTrunkSignal: trunkPort?.signal ?? null,
    isTrunkLinkDevice: device.role === 'stagebox' && trunkPort !== undefined,
    hasFixedBuiltInTrunk: false,
  };
}

/** Infers the primary audio/signal output connector of a source `ItemModel` (mic, DI, wireless RX, mixer). */
export function inferModelOutputConnector(model: ItemModel | undefined): string {
  if (!model) return 'xlr-3m';
  const audioOut = model.ports.items.find(
    (p) => p.direction === 'out' && p.signal.startsWith('audio-'),
  );
  if (audioOut) return audioOut.connector;
  const anyOut = model.ports.items.find(
    (p) => p.direction === 'out' && p.signal !== 'power-ac' && p.signal !== 'power-dc',
  );
  if (anyOut) return anyOut.connector;
  return 'xlr-3m';
}

/** Infers the primary audio/signal input connector of a destination `ItemModel` (speaker, IEM TX, mixer). */
export function inferModelInputConnector(model: ItemModel | undefined): string {
  if (!model) return 'xlr-3f';
  const audioIn = model.ports.items.find(
    (p) => p.direction === 'in' && p.signal.startsWith('audio-'),
  );
  if (audioIn) return audioIn.connector;
  const anyIn = model.ports.items.find(
    (p) => p.direction === 'in' && p.signal !== 'power-ac' && p.signal !== 'power-dc',
  );
  if (anyIn) return anyIn.connector;
  return 'xlr-3f';
}

function formatHopSummary(hops: readonly ResolvedPatchHop[]): string {
  if (hops.length === 0) return '—';
  return hops
    .map((h) => {
      if (h.portLabel) return `${h.deviceLabel} ${h.portLabel}`;
      return h.channel !== null ? `${h.deviceLabel} Ch\u00A0${h.channel}` : h.deviceLabel;
    })
    .join(' → ');
}

/**
 * Resolves the full ordered multi-hop signal chain for an `EventInputPatch`:
 * - Uses explicit `patch.routingHops.items` when non-empty (per-channel override).
 * - Otherwise walks `entryDeviceId -> upstreamDeviceId -> ... -> mixer` using
 *   `upstreamStartChannel` offsets (with cycle detection), or falls back to direct `mixerDeviceId`.
 */
export function resolveInputSignalChain(
  patch: EventInputPatch,
  devicesById: ReadonlyMap<string, EventPatchDevice>,
): ResolvedPatchChain {
  if (patch.routingHops.items.length > 0) {
    const hops: ResolvedPatchHop[] = [];
    for (const h of patch.routingHops.items) {
      const dev = devicesById.get(h.deviceId);
      if (!dev) continue;
      hops.push({
        deviceId: dev.id,
        deviceLabel: dev.label,
        role: dev.role,
        channel: h.channel,
        ...(h.portLabel ? { portLabel: h.portLabel } : {}),
      });
    }
    const lastMixer = [...hops].reverse().find((h) => h.role === 'mixer') ?? null;
    const mixerDeviceId = lastMixer?.deviceId ?? patch.mixerDeviceId;
    const mixerChannel = lastMixer?.channel ?? patch.mixerChannel;
    if (!lastMixer && patch.mixerDeviceId) {
      const mDev = devicesById.get(patch.mixerDeviceId);
      if (mDev) {
        hops.push({
          deviceId: mDev.id,
          deviceLabel: mDev.label,
          role: mDev.role,
          channel: patch.mixerChannel,
        });
      }
    }
    return {
      hops,
      mixerDeviceId,
      mixerChannel,
      hasCycle: false,
      summary: formatHopSummary(hops),
    };
  }

  const hops: ResolvedPatchHop[] = [];
  let hasCycle = false;

  if (patch.entryDeviceId) {
    const visited = new Set<string>();
    let curId: string | null = patch.entryDeviceId;
    let curCh: number | null = patch.entryChannel;
    while (curId) {
      if (visited.has(curId)) {
        hasCycle = true;
        break;
      }
      visited.add(curId);
      const dev = devicesById.get(curId);
      if (!dev) break;
      const resolvedCh =
        dev.role === 'mixer' &&
        patch.mixerChannel !== null &&
        (curCh === null || patch.mixerDeviceId === dev.id)
          ? patch.mixerChannel
          : curCh;
      hops.push({
        deviceId: dev.id,
        deviceLabel: dev.label,
        role: dev.role,
        channel: resolvedCh,
      });
      if (dev.role === 'mixer' || !dev.upstreamDeviceId) break;
      if (curCh !== null && dev.upstreamStartChannel !== null) {
        curCh = dev.upstreamStartChannel + (curCh - 1);
      } else if (dev.upstreamStartChannel === null) {
        const nextDev = devicesById.get(dev.upstreamDeviceId);
        if (nextDev?.role === 'mixer' && patch.mixerChannel !== null) {
          curCh = patch.mixerChannel;
        }
      }
      curId = dev.upstreamDeviceId;
    }
  }

  // Append direct mixer target if chain did not already terminate at a mixer
  const terminalMixer = [...hops].reverse().find((h) => h.role === 'mixer') ?? null;
  if (!terminalMixer && patch.mixerDeviceId) {
    const mDev = devicesById.get(patch.mixerDeviceId);
    if (mDev) {
      hops.push({
        deviceId: mDev.id,
        deviceLabel: mDev.label,
        role: mDev.role,
        channel: patch.mixerChannel,
      });
    }
  }

  const finalMixer = [...hops].reverse().find((h) => h.role === 'mixer') ?? null;
  return {
    hops,
    mixerDeviceId: finalMixer?.deviceId ?? patch.mixerDeviceId,
    mixerChannel: finalMixer?.channel ?? patch.mixerChannel,
    hasCycle,
    summary: formatHopSummary(hops),
  };
}

function parseTrailingPositiveInt(label: string): number | null {
  const m = /(\d+)\s*$/.exec(label.trim());
  if (!m?.[1]) return null;
  const n = Number(m[1]);
  return Number.isInteger(n) && n >= 1 ? n : null;
}

/**
 * Resolves the ordered signal chain for an `EventOutputPatch` (Console Out -> Stagebox/Return -> Destination).
 */
export function resolveOutputSignalChain(
  patch: EventOutputPatch,
  devicesById: ReadonlyMap<string, EventPatchDevice>,
): ResolvedPatchChain {
  const hops: ResolvedPatchHop[] = [];
  const trimmedLabel = patch.mixerOutputLabel.trim();
  const portLabel = trimmedLabel || `Out ${patch.outputNumber}`;
  // Derive per-mixer output index from numbered port labels (e.g. "Amp Ch 1" -> 1) so
  // multi-mixer events don't compare act-wide outputNumber against secondary amp capacity.
  const derivedMixerCh = trimmedLabel ? parseTrailingPositiveInt(trimmedLabel) : patch.outputNumber;

  if (patch.routingHops.items.length > 0) {
    const explicitHops: ResolvedPatchHop[] = [];
    for (const h of patch.routingHops.items) {
      const dev = devicesById.get(h.deviceId);
      if (!dev) continue;
      explicitHops.push({
        deviceId: dev.id,
        deviceLabel: dev.label,
        role: dev.role,
        channel: h.channel,
        ...(h.portLabel ? { portLabel: h.portLabel } : {}),
      });
    }
    const firstMixer = explicitHops.find((h) => h.role === 'mixer') ?? null;
    if (!firstMixer && patch.mixerDeviceId) {
      const mDev = devicesById.get(patch.mixerDeviceId);
      if (mDev) {
        hops.push({
          deviceId: mDev.id,
          deviceLabel: mDev.label,
          role: mDev.role,
          channel: derivedMixerCh,
          portLabel,
        });
      }
    }
    hops.push(...explicitHops);
    const firstMixerCh = firstMixer
      ? (firstMixer.channel ??
        (firstMixer.portLabel ? parseTrailingPositiveInt(firstMixer.portLabel) : null))
      : derivedMixerCh;
    return {
      hops,
      mixerDeviceId: firstMixer?.deviceId ?? patch.mixerDeviceId,
      mixerChannel: firstMixerCh,
      hasCycle: false,
      summary: formatHopSummary(hops),
    };
  }

  let hasCycle = false;
  let discoveredMixerId: string | null = patch.mixerDeviceId;
  const chainToStage: ResolvedPatchHop[] = [];
  if (patch.returnDeviceId) {
    // Walk upstream from returnDeviceId to discover intermediate stageboxes and mixer, then reverse for Out -> Stage order
    const visited = new Set<string>();
    let curId: string | null = patch.returnDeviceId;
    let curCh: number | null = patch.returnChannel;
    while (curId) {
      if (visited.has(curId)) {
        hasCycle = true;
        break;
      }
      visited.add(curId);
      const dev = devicesById.get(curId);
      if (!dev) break;
      if (dev.role === 'mixer') {
        discoveredMixerId ??= dev.id;
        break;
      }
      chainToStage.push({
        deviceId: dev.id,
        deviceLabel: dev.label,
        role: dev.role,
        channel: curCh,
      });
      if (!dev.upstreamDeviceId) break;
      if (curCh !== null && dev.upstreamReturnStartChannel !== null) {
        curCh = dev.upstreamReturnStartChannel + (curCh - 1);
      }
      curId = dev.upstreamDeviceId;
    }
  }

  if (discoveredMixerId) {
    const mDev = devicesById.get(discoveredMixerId);
    if (mDev) {
      hops.push({
        deviceId: mDev.id,
        deviceLabel: mDev.label,
        role: mDev.role,
        channel: derivedMixerCh,
        portLabel,
      });
    }
  }
  hops.push(...chainToStage.reverse());

  return {
    hops,
    mixerDeviceId: discoveredMixerId,
    mixerChannel: derivedMixerCh,
    hasCycle,
    summary: formatHopSummary(hops),
  };
}

/**
 * Maps a Patch List cable run's signal type and endpoints to the legacy count-based
 * readiness requirement kind it supersedes under Two-Tier Cable Readiness.
 */
export function signalTypeToReadinessKind(
  signalType: string,
  sourceConn: string,
  destConn: string,
): string | null {
  if (
    signalType === 'audio-analog-cat' ||
    signalType === 'audio-digital-slink' ||
    signalType === 'audio-digital-dante' ||
    signalType === 'audio-digital-aes50' ||
    NETWORK_CONNECTORS.has(sourceConn) ||
    NETWORK_CONNECTORS.has(destConn)
  ) {
    return 'shielded-cat6';
  }
  if (signalType === 'audio-analog-speaker') return 'nl4-speaker-cable';
  if (signalType === 'audio-digital-adat' || signalType === 'audio-digital-spdif') {
    return 'adat-toslink';
  }
  if (signalType === 'audio-analog-mic-line' || signalType === 'audio-digital-aes3') {
    if (
      sourceConn.startsWith('trs-6.35') &&
      (destConn.startsWith('trs-6.35') || destConn === 'xlr-combo-f')
    ) {
      return 'trs-cable';
    }
    return 'xlr-cable';
  }
  if (signalType === 'audio-analog-inst' && sourceConn.startsWith('trs-6.35')) return 'trs-cable';
  return null;
}
