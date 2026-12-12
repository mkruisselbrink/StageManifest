// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Per-act input and output patch hardware validation helpers used by `validateEventPatches`.
 */

import { cableMatchesEndpoints, checkConnectorMating } from '../interconnect/matcher.js';
import type { ConnectorMateStatus, ConnectorTypeRecord } from '../interconnect/types.js';
import type { ItemModel } from '../types/catalog.js';
import type { ResolvedActPatches } from './effective-patch.js';
import {
  getDeviceChannelCapabilities,
  inferModelInputConnector,
  inferModelOutputConnector,
} from './routing.js';
import type { EventPatchDevice, PatchValidationIssue } from './types.js';

/** Context required to validate a single resolved act's inputs and outputs. */
export interface ActValidationContext {
  readonly actEntry: ResolvedActPatches;
  readonly devicesById: ReadonlyMap<string, EventPatchDevice>;
  readonly modelsById: ReadonlyMap<string, ItemModel>;
  readonly connectors: readonly ConnectorTypeRecord[];
  readonly issues: PatchValidationIssue[];
}

/**
 * Evaluates whether `srcConn` and any connector in `targetConns` mate cleanly (either directly
 * for M→F XLR chains, via a standard symmetric M-to-M cable bridging two female chassis jacks
 * such as NL4 / 1/4" TRS / EtherCON / BNC / TOSLINK, or via an explicit adapter `cableModel`).
 */
function checkPatchEndpointCompatibility(
  srcConn: string,
  targetConns: readonly string[],
  registry: readonly ConnectorTypeRecord[],
  explicitCable: ItemModel | undefined,
): ConnectorMateStatus {
  let best: ConnectorMateStatus = 'incompatible';
  for (const dstConn of targetConns) {
    // 1. Explicit cable model override (e.g. adapter cable)
    if (explicitCable?.specs.interconnect) {
      const m = cableMatchesEndpoints(explicitCable.specs.interconnect, srcConn, dstConn, registry);
      if (m.ok && !m.warn) return 'clean';
      if (m.ok) best = 'warn';
    }
    // 2. Direct asymmetric M→F mating (e.g. xlr-3m -> xlr-3f)
    const direct = checkConnectorMating(srcConn, dstConn, registry);
    if (direct === 'clean') return 'clean';
    if (direct === 'warn') best = 'warn';

    // 3. Standard symmetric male-to-male cable bridging two female chassis jacks
    for (const plug of registry) {
      if (plug.gender !== 'male' || plug.family === 'XLR' || plug.family === 'Power AC') continue;
      const m1 = checkConnectorMating(plug.id, srcConn, registry);
      if (m1 === 'incompatible') continue;
      const m2 = checkConnectorMating(plug.id, dstConn, registry);
      if (m2 === 'incompatible') continue;
      if (m1 === 'clean' && m2 === 'clean') return 'clean';
      best = 'warn';
    }
  }
  return best;
}

/** Validates input collisions, hop capacities/directions, 48V safety, connectors, shared stands, and outputs for one act. */
export function validateSingleActPatches(ctx: ActValidationContext): void {
  const { actEntry, devicesById, modelsById, connectors, issues } = ctx;
  const { act, inputs, outputs } = actEntry;
  const activeInputs = inputs.filter((e) => e.isActive);
  const activeOutputs = outputs.filter((e) => e.isActive);

  const logicalInSeen = new Map<number, string>();
  const logicalOutSeen = new Map<number, string>();
  const mixerInSeen = new Map<string, number>();
  const mixerOutSeen = new Map<string, number>();
  const hopInSeen = new Map<string, number>();
  const hopOutSeen = new Map<string, number>();
  const inputsPerMixer = new Map<string, number>();
  const outputsPerMixer = new Map<string, number>();

  const effInputById = new Map<string, (typeof inputs)[number]>();
  for (const e of inputs) {
    effInputById.set(e.patch.id, e);
    if (e.basePatch) effInputById.set(e.basePatch.id, e);
  }

  const pushActIssue = (
    severity: PatchValidationIssue['severity'],
    code: PatchValidationIssue['code'],
    patchKind: PatchValidationIssue['patchKind'],
    patchId: string | null,
    deviceId: string | null,
    message: string,
  ) => {
    issues.push({
      severity,
      code,
      actId: act.id,
      actName: act.name,
      patchKind,
      patchId,
      deviceId,
      message,
    });
  };

  for (const eff of activeInputs) {
    const p = eff.patch;
    const model = p.gearModelId ? modelsById.get(p.gearModelId) : undefined;
    const rowLabel = `Ch ${p.channelNumber} (${p.sourceName || 'Untitled'})`;

    const prevSource = logicalInSeen.get(p.channelNumber);
    if (prevSource !== undefined) {
      pushActIssue(
        'error',
        'duplicate_channel_number',
        'input',
        p.id,
        null,
        `${rowLabel} shares input slot Ch ${p.channelNumber} with "${prevSource}".`,
      );
    } else {
      logicalInSeen.set(p.channelNumber, p.sourceName || 'Untitled');
    }

    // Validate all mixer hops (including intermediate sub-mixers) plus terminal mixer fallback
    const mixerHops = eff.chain.hops.filter((h) => h.role === 'mixer');
    const checkedMixers = new Set<string>();
    for (const mHop of mixerHops) {
      checkedMixers.add(mHop.deviceId);
      inputsPerMixer.set(mHop.deviceId, (inputsPerMixer.get(mHop.deviceId) ?? 0) + 1);
      if (mHop.channel !== null) {
        const mKey = `${mHop.deviceId}:${mHop.channel}`;
        const prevCh = mixerInSeen.get(mKey);
        const mDev = devicesById.get(mHop.deviceId);
        if (prevCh !== undefined) {
          pushActIssue(
            'error',
            'duplicate_mixer_channel',
            'input',
            p.id,
            mHop.deviceId,
            `${rowLabel} collides with Ch ${prevCh} on ${mDev?.label ?? 'Mixer'} In ${mHop.channel}.`,
          );
        } else {
          mixerInSeen.set(mKey, p.channelNumber);
        }
        if (mDev) {
          const caps = getDeviceChannelCapabilities(mDev, modelsById.get(mDev.modelId));
          if (caps.maxInputs !== null && mHop.channel > caps.maxInputs) {
            pushActIssue(
              'error',
              'mixer_input_overflow',
              'input',
              p.id,
              mDev.id,
              `${rowLabel} targets ${mDev.label} In ${mHop.channel}, exceeding its ${caps.maxInputs}-input capacity.`,
            );
          }
        }
      }
    }
    if (eff.chain.mixerDeviceId && !checkedMixers.has(eff.chain.mixerDeviceId)) {
      inputsPerMixer.set(
        eff.chain.mixerDeviceId,
        (inputsPerMixer.get(eff.chain.mixerDeviceId) ?? 0) + 1,
      );
    }

    for (const hop of eff.chain.hops) {
      if (hop.role === 'mixer' || hop.channel === null) continue;
      const dev = devicesById.get(hop.deviceId);
      if (!dev) continue;
      const hKey = `${hop.deviceId}:${hop.channel}`;
      const prevCh = hopInSeen.get(hKey);
      if (prevCh !== undefined) {
        pushActIssue(
          'error',
          'duplicate_hop_channel',
          'input',
          p.id,
          dev.id,
          `${rowLabel} collides with Ch ${prevCh} on ${dev.label} Ch ${hop.channel}.`,
        );
      } else {
        hopInSeen.set(hKey, p.channelNumber);
      }

      const caps = getDeviceChannelCapabilities(dev, modelsById.get(dev.modelId));
      if (caps.maxInputs === null && caps.maxOutputs !== null && caps.maxOutputs > 0) {
        pushActIssue(
          'error',
          'hop_direction_mismatch',
          'input',
          p.id,
          dev.id,
          `${rowLabel} routes an input through return-only device "${dev.label}".`,
        );
      } else if (caps.maxInputs !== null && hop.channel > caps.maxInputs) {
        pushActIssue(
          'error',
          'hop_channel_overflow',
          'input',
          p.id,
          dev.id,
          `${rowLabel} uses ${dev.label} Ch ${hop.channel}, exceeding its ${caps.maxInputs}-channel send capacity.`,
        );
      }
    }

    if (model) {
      const isRibbon = (model.specs.micType ?? '').toLowerCase().includes('ribbon');
      const needs48v =
        model.specs.phantomPowerRequired === true ||
        model.ports.items.some((pt) => pt.phantomPowerRequired === true);
      if (isRibbon && p.phantom48v && !needs48v) {
        pushActIssue(
          'error',
          'ribbon_phantom_48v',
          'input',
          p.id,
          null,
          `${rowLabel}: 48V phantom power is enabled on Ribbon mic "${model.name}" — verify it is active/protected.`,
        );
      } else if (needs48v && !p.phantom48v) {
        pushActIssue(
          'warning',
          'missing_phantom_48v',
          'input',
          p.id,
          null,
          `${rowLabel}: "${model.name}" requires 48V phantom power, but 48V is off.`,
        );
      } else if (model.specs.phantomPowerRequired === false && !needs48v && p.phantom48v) {
        pushActIssue(
          'info',
          'unnecessary_phantom_48v',
          'input',
          p.id,
          null,
          `${rowLabel}: 48V is enabled on "${model.name}", which does not require phantom power.`,
        );
      }
    }

    if (model && eff.chain.hops.length > 0) {
      const srcConn = inferModelOutputConnector(model);
      const firstHop = eff.chain.hops[0]!;
      const firstDev = devicesById.get(firstHop.deviceId);
      const firstCaps = firstDev
        ? getDeviceChannelCapabilities(firstDev, modelsById.get(firstDev.modelId))
        : null;
      const targetConns = firstCaps?.stageInputConnectors ?? [];
      if (targetConns.length > 0) {
        const explicitCable = p.cableModelId ? modelsById.get(p.cableModelId) : undefined;
        const mate = checkPatchEndpointCompatibility(
          srcConn,
          targetConns,
          connectors,
          explicitCable,
        );
        if (mate === 'incompatible') {
          pushActIssue(
            'warning',
            'connector_mismatch',
            'input',
            p.id,
            firstDev?.id ?? null,
            `${rowLabel}: ${model.name} (${srcConn}) does not mate with ${firstDev?.label ?? 'input'} (${targetConns.join(' / ')}) — verify DI or adapter.`,
          );
        } else if (mate === 'warn') {
          pushActIssue(
            'warning',
            'connector_warning',
            'input',
            p.id,
            firstDev?.id ?? null,
            `${rowLabel}: ${srcConn} ↔ ${targetConns[0]} mates with caveat — check balanced/unbalanced or locking fit.`,
          );
        }
      }
    }

    // Walk full sharedStandWithPatchId chain to catch cycles of any length & transitive invalid hosts
    if (p.sharedStandWithPatchId) {
      const visited = new Set<string>([p.id]);
      if (eff.basePatch) visited.add(eff.basePatch.id);
      let nextId: string | null = p.sharedStandWithPatchId;
      let terminalHost: (typeof inputs)[number] | null = null;
      let cycleDetected = false;
      let missingDetected = false;
      let unusedHost: (typeof inputs)[number] | null = null;

      while (nextId) {
        const target = effInputById.get(nextId);
        if (!target) {
          missingDetected = true;
          break;
        }
        if (
          visited.has(target.patch.id) ||
          (target.basePatch && visited.has(target.basePatch.id))
        ) {
          cycleDetected = true;
          break;
        }
        visited.add(target.patch.id);
        if (target.basePatch) visited.add(target.basePatch.id);
        if (!target.isActive) {
          unusedHost = target;
          break;
        }
        terminalHost = target;
        nextId = target.patch.sharedStandWithPatchId;
      }

      if (missingDetected) {
        pushActIssue(
          'warning',
          'invalid_shared_stand',
          'input',
          p.id,
          null,
          `${rowLabel} shares a stand with a missing channel.`,
        );
      } else if (cycleDetected) {
        pushActIssue(
          'warning',
          'invalid_shared_stand',
          'input',
          p.id,
          null,
          `${rowLabel} has a circular shared-stand reference.`,
        );
      } else if (unusedHost) {
        pushActIssue(
          'warning',
          'invalid_shared_stand',
          'input',
          p.id,
          null,
          `${rowLabel} shares a stand with Ch ${unusedHost.patch.channelNumber}, which is marked Unused in ${act.name}.`,
        );
      } else if (terminalHost && terminalHost.patch.standType === 'none') {
        pushActIssue(
          'warning',
          'invalid_shared_stand',
          'input',
          p.id,
          null,
          `${rowLabel} shares a stand with Ch ${terminalHost.patch.channelNumber}, which is set to Handheld / None.`,
        );
      }
    }
  }

  for (const eff of activeOutputs) {
    const p = eff.patch;
    const rowLabel = `Out ${p.outputNumber} (${p.busName || 'Untitled'})`;

    const prevBus = logicalOutSeen.get(p.outputNumber);
    if (prevBus !== undefined) {
      pushActIssue(
        'error',
        'duplicate_channel_number',
        'output',
        p.id,
        null,
        `${rowLabel} shares output slot Out ${p.outputNumber} with "${prevBus}".`,
      );
    } else {
      logicalOutSeen.set(p.outputNumber, p.busName || 'Untitled');
    }

    const effMixerId = eff.chain.mixerDeviceId;
    if (effMixerId) {
      outputsPerMixer.set(effMixerId, (outputsPerMixer.get(effMixerId) ?? 0) + 1);
      const mDev = devicesById.get(effMixerId);
      const outPortKey = (p.mixerOutputLabel.trim() || `Out ${p.outputNumber}`).toLowerCase();
      const mOutKey = `${effMixerId}:${outPortKey}`;
      const prevOut = mixerOutSeen.get(mOutKey);
      if (prevOut !== undefined) {
        pushActIssue(
          'error',
          'duplicate_mixer_channel',
          'output',
          p.id,
          effMixerId,
          `${rowLabel} collides with Out ${prevOut} on ${mDev?.label ?? 'Mixer'} ${p.mixerOutputLabel.trim() || `Out ${p.outputNumber}`}.`,
        );
      } else {
        mixerOutSeen.set(mOutKey, p.outputNumber);
      }
      if (mDev) {
        const caps = getDeviceChannelCapabilities(mDev, modelsById.get(mDev.modelId));
        if (
          caps.maxOutputs !== null &&
          eff.chain.mixerChannel !== null &&
          eff.chain.mixerChannel > caps.maxOutputs
        ) {
          pushActIssue(
            'error',
            'mixer_output_overflow',
            'output',
            p.id,
            mDev.id,
            `${rowLabel} targets ${mDev.label} Out ${eff.chain.mixerChannel}, exceeding its ${caps.maxOutputs}-output capacity.`,
          );
        }
      }
    }

    for (const hop of eff.chain.hops) {
      if (hop.role === 'mixer' || hop.channel === null) continue;
      const dev = devicesById.get(hop.deviceId);
      if (!dev) continue;
      const hKey = `${hop.deviceId}:${hop.channel}`;
      const prevOut = hopOutSeen.get(hKey);
      if (prevOut !== undefined) {
        pushActIssue(
          'error',
          'duplicate_hop_channel',
          'output',
          p.id,
          dev.id,
          `${rowLabel} collides with Out ${prevOut} on ${dev.label} Return ${hop.channel}.`,
        );
      } else {
        hopOutSeen.set(hKey, p.outputNumber);
      }

      const caps = getDeviceChannelCapabilities(dev, modelsById.get(dev.modelId));
      if (caps.maxOutputs === null && caps.maxInputs !== null && caps.maxInputs > 0) {
        pushActIssue(
          'error',
          'hop_direction_mismatch',
          'output',
          p.id,
          dev.id,
          `${rowLabel} routes an output return through send-only device "${dev.label}".`,
        );
      } else if (caps.maxOutputs !== null && hop.channel > caps.maxOutputs) {
        pushActIssue(
          'error',
          'hop_channel_overflow',
          'output',
          p.id,
          dev.id,
          `${rowLabel} uses ${dev.label} Return ${hop.channel}, exceeding its ${caps.maxOutputs}-channel return capacity.`,
        );
      }
    }

    if (p.destinationModelId && eff.chain.hops.length > 0) {
      const destModel = modelsById.get(p.destinationModelId);
      const lastHop = eff.chain.hops[eff.chain.hops.length - 1]!;
      const lastDev = devicesById.get(lastHop.deviceId);
      const lastCaps = lastDev
        ? getDeviceChannelCapabilities(lastDev, modelsById.get(lastDev.modelId))
        : null;
      const returnConns = lastCaps?.stageReturnConnectors ?? [];
      if (destModel && returnConns.length > 0) {
        const dstConn = inferModelInputConnector(destModel);
        const explicitCable = p.cableModelId ? modelsById.get(p.cableModelId) : undefined;
        const mate = checkPatchEndpointCompatibility(
          dstConn,
          returnConns,
          connectors,
          explicitCable,
        );
        if (mate === 'incompatible') {
          pushActIssue(
            'warning',
            'connector_mismatch',
            'output',
            p.id,
            lastDev?.id ?? null,
            `${rowLabel}: ${lastDev?.label ?? 'output'} (${returnConns.join(' / ')}) does not mate with ${destModel.name} (${dstConn}) — verify adapter/cable.`,
          );
        } else if (mate === 'warn') {
          pushActIssue(
            'warning',
            'connector_warning',
            'output',
            p.id,
            lastDev?.id ?? null,
            `${rowLabel}: ${returnConns[0]} ↔ ${dstConn} mates with caveat.`,
          );
        }
      }
    }
  }

  for (const [mId, count] of inputsPerMixer) {
    const mDev = devicesById.get(mId);
    if (!mDev) continue;
    const caps = getDeviceChannelCapabilities(mDev, modelsById.get(mDev.modelId));
    if (caps.maxInputs !== null && count > caps.maxInputs) {
      pushActIssue(
        'error',
        'mixer_input_overflow',
        'device',
        null,
        mDev.id,
        `${act.name} patches ${count} active inputs into ${mDev.label}, exceeding its ${caps.maxInputs}-input capacity.`,
      );
    }
  }
  for (const [mId, count] of outputsPerMixer) {
    const mDev = devicesById.get(mId);
    if (!mDev) continue;
    const caps = getDeviceChannelCapabilities(mDev, modelsById.get(mDev.modelId));
    if (caps.maxOutputs !== null && count > caps.maxOutputs) {
      pushActIssue(
        'error',
        'mixer_output_overflow',
        'device',
        null,
        mDev.id,
        `${act.name} patches ${count} active outputs from ${mDev.label}, exceeding its ${caps.maxOutputs}-output capacity.`,
      );
    }
  }
}
