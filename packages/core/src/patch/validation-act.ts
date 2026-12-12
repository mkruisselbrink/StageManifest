// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Per-act input and output patch hardware validation helpers used by `validateEventPatches`.
 */

import { checkConnectorMating } from '../interconnect/matcher.js';
import type { ConnectorTypeRecord } from '../interconnect/types.js';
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

/** Validates input collisions, hop capacities/directions, 48V safety, connectors, shared stands, and outputs for one act. */
export function validateSingleActPatches(ctx: ActValidationContext): void {
  const { actEntry, devicesById, modelsById, connectors, issues } = ctx;
  const { act, inputs, outputs } = actEntry;
  const activeInputs = inputs.filter((e) => e.isActive);
  const activeOutputs = outputs.filter((e) => e.isActive);

  const mixerInSeen = new Map<string, number>();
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

    if (eff.chain.mixerDeviceId) {
      inputsPerMixer.set(
        eff.chain.mixerDeviceId,
        (inputsPerMixer.get(eff.chain.mixerDeviceId) ?? 0) + 1,
      );
      if (eff.chain.mixerChannel !== null) {
        const mKey = `${eff.chain.mixerDeviceId}:${eff.chain.mixerChannel}`;
        const prevCh = mixerInSeen.get(mKey);
        const mDev = devicesById.get(eff.chain.mixerDeviceId);
        if (prevCh !== undefined) {
          pushActIssue(
            'error',
            'duplicate_mixer_channel',
            'input',
            p.id,
            eff.chain.mixerDeviceId,
            `${rowLabel} collides with Ch ${prevCh} on ${mDev?.label ?? 'Mixer'} In ${eff.chain.mixerChannel}.`,
          );
        } else {
          mixerInSeen.set(mKey, p.channelNumber);
        }

        if (mDev) {
          const caps = getDeviceChannelCapabilities(mDev, modelsById.get(mDev.modelId));
          if (caps.maxInputs !== null && eff.chain.mixerChannel > caps.maxInputs) {
            pushActIssue(
              'error',
              'mixer_input_overflow',
              'input',
              p.id,
              mDev.id,
              `${rowLabel} targets ${mDev.label} In ${eff.chain.mixerChannel}, exceeding its ${caps.maxInputs}-input capacity.`,
            );
          }
        }
      }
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
      if (isRibbon && p.phantom48v && model.specs.phantomPowerRequired !== true) {
        pushActIssue(
          'error',
          'ribbon_phantom_48v',
          'input',
          p.id,
          null,
          `${rowLabel}: 48V phantom power is enabled on Ribbon mic "${model.name}" — verify it is active/protected.`,
        );
      } else if (model.specs.phantomPowerRequired === true && !p.phantom48v) {
        pushActIssue(
          'warning',
          'missing_phantom_48v',
          'input',
          p.id,
          null,
          `${rowLabel}: "${model.name}" requires 48V phantom power, but 48V is off.`,
        );
      } else if (model.specs.phantomPowerRequired === false && p.phantom48v) {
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
      if (firstCaps?.stageInputConnector) {
        const mate = checkConnectorMating(srcConn, firstCaps.stageInputConnector, connectors);
        if (mate === 'incompatible') {
          pushActIssue(
            'warning',
            'connector_mismatch',
            'input',
            p.id,
            firstDev?.id ?? null,
            `${rowLabel}: ${model.name} (${srcConn}) does not directly mate with ${firstDev?.label ?? 'input'} (${firstCaps.stageInputConnector}) — verify DI or adapter.`,
          );
        } else if (mate === 'warn') {
          pushActIssue(
            'warning',
            'connector_warning',
            'input',
            p.id,
            firstDev?.id ?? null,
            `${rowLabel}: ${srcConn} ↔ ${firstCaps.stageInputConnector} mates with caveat — check balanced/unbalanced or locking fit.`,
          );
        }
      }
    }

    if (p.sharedStandWithPatchId) {
      const target = effInputById.get(p.sharedStandWithPatchId);
      if (!target) {
        pushActIssue(
          'warning',
          'invalid_shared_stand',
          'input',
          p.id,
          null,
          `${rowLabel} shares a stand with a missing channel.`,
        );
      } else if (!target.isActive) {
        pushActIssue(
          'warning',
          'invalid_shared_stand',
          'input',
          p.id,
          null,
          `${rowLabel} shares a stand with Ch ${target.patch.channelNumber}, which is marked Unused in ${act.name}.`,
        );
      } else if (
        target.patch.id === p.id ||
        target.patch.sharedStandWithPatchId === p.id ||
        target.patch.sharedStandWithPatchId === eff.basePatch?.id
      ) {
        pushActIssue(
          'warning',
          'invalid_shared_stand',
          'input',
          p.id,
          null,
          `${rowLabel} has a circular shared-stand reference.`,
        );
      } else if (target.patch.standType === 'none' && !target.patch.sharedStandWithPatchId) {
        pushActIssue(
          'warning',
          'invalid_shared_stand',
          'input',
          p.id,
          null,
          `${rowLabel} shares a stand with Ch ${target.patch.channelNumber}, which is set to Handheld / None.`,
        );
      }
    }
  }

  for (const eff of activeOutputs) {
    const p = eff.patch;
    const rowLabel = `Out ${p.outputNumber} (${p.busName || 'Untitled'})`;
    if (p.mixerDeviceId) {
      outputsPerMixer.set(p.mixerDeviceId, (outputsPerMixer.get(p.mixerDeviceId) ?? 0) + 1);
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
      if (destModel && lastCaps?.stageReturnConnector) {
        const dstConn = inferModelInputConnector(destModel);
        const mate = checkConnectorMating(lastCaps.stageReturnConnector, dstConn, connectors);
        if (mate === 'incompatible') {
          pushActIssue(
            'warning',
            'connector_mismatch',
            'output',
            p.id,
            lastDev?.id ?? null,
            `${rowLabel}: ${lastDev?.label ?? 'output'} (${lastCaps.stageReturnConnector}) does not directly mate with ${destModel.name} (${dstConn}) — verify adapter/cable.`,
          );
        } else if (mate === 'warn') {
          pushActIssue(
            'warning',
            'connector_warning',
            'output',
            p.id,
            lastDev?.id ?? null,
            `${rowLabel}: ${lastCaps.stageReturnConnector} ↔ ${dstConn} mates with caveat.`,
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
