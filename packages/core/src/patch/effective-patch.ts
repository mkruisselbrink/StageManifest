// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Festival Base inheritance resolution (`resolveEffectiveActPatches`) and
 * stand display formatting (`formatPatchStandDisplay`) with structured
 * `sharedStandWithPatchId` resolution.
 */

import { formatStandTypeLabel, type StandTypeRecord } from '../specs/schema-registry.js';
import { resolveInputSignalChain, resolveOutputSignalChain } from './routing.js';
import type {
  EffectiveInputPatch,
  EffectiveOutputPatch,
  EventAct,
  EventInputPatch,
  EventOutputPatch,
  EventPatchDevice,
} from './types.js';

/** Resolved effective input and output patches for a single act. */
export interface ResolvedActPatches {
  readonly act: EventAct;
  readonly inputs: readonly EffectiveInputPatch[];
  readonly outputs: readonly EffectiveOutputPatch[];
}

/**
 * Formats a concise human-readable stand description for an input patch row,
 * resolving `sharedStandWithPatchId` against the act's effective rows.
 */
export function formatPatchStandDisplay(
  patch: EventInputPatch,
  effectiveInputs: readonly EffectiveInputPatch[],
  standTypes?: readonly StandTypeRecord[],
): string {
  if (patch.sharedStandWithPatchId) {
    const host = effectiveInputs.find(
      (e) =>
        e.patch.id === patch.sharedStandWithPatchId ||
        e.basePatch?.id === patch.sharedStandWithPatchId,
    );
    if (host) {
      const hostName = host.patch.sourceName.trim() ? ` (${host.patch.sourceName.trim()})` : '';
      const suffix = host.isActive ? '' : ' · Unused';
      return `↳\u00a0Shared\u00a0w/ Ch ${host.patch.channelNumber}${hostName}${suffix}`;
    }
    return '↳\u00a0Shared stand (unresolved)';
  }
  if (patch.standType === 'none') {
    return patch.standNote.trim() ? `Handheld · ${patch.standNote.trim()}` : 'Handheld';
  }
  if (patch.standType === 'custom') {
    return patch.standNote.trim() || 'Custom stand';
  }
  const base = formatStandTypeLabel(patch.standType, standTypes);
  return patch.standNote.trim() ? `${base} · ${patch.standNote.trim()}` : base;
}

/**
 * Resolves effective input and output patch rows for every act on an event,
 * overlaying act-level `replace` / `unused` overrides and guest channels on top
 * of `festival_base` (when present).
 */
export function resolveEffectiveActPatches(
  acts: readonly EventAct[],
  devices: readonly EventPatchDevice[],
  inputPatches: readonly EventInputPatch[],
  outputPatches: readonly EventOutputPatch[],
): readonly ResolvedActPatches[] {
  const devicesById = new Map(devices.map((d) => [d.id, d]));
  const sortedActs = [...acts].sort((a, b) => {
    if (a.actKind !== b.actKind) return a.actKind === 'festival_base' ? -1 : 1;
    return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);
  });

  const baseAct = sortedActs.find((a) => a.actKind === 'festival_base') ?? null;
  const baseInputs = baseAct
    ? inputPatches
        .filter((p) => p.actId === baseAct.id)
        .sort((a, b) => a.channelNumber - b.channelNumber || a.sortOrder - b.sortOrder)
    : [];
  const baseOutputs = baseAct
    ? outputPatches
        .filter((p) => p.actId === baseAct.id)
        .sort((a, b) => a.outputNumber - b.outputNumber || a.sortOrder - b.sortOrder)
    : [];

  return sortedActs.map((act) => {
    const ownInputs = inputPatches.filter((p) => p.actId === act.id);
    const ownOutputs = outputPatches.filter((p) => p.actId === act.id);

    if (act.actKind === 'festival_base' || !baseAct) {
      const inputs: EffectiveInputPatch[] = ownInputs
        .map((p) => ({
          patch: p,
          origin: 'act_only' as const,
          basePatch: null,
          isActive: p.overrideAction !== 'unused',
          chain: resolveInputSignalChain(p, devicesById),
        }))
        .sort(
          (a, b) =>
            a.patch.channelNumber - b.patch.channelNumber || a.patch.sortOrder - b.patch.sortOrder,
        );
      const outputs: EffectiveOutputPatch[] = ownOutputs
        .map((p) => ({
          patch: p,
          origin: 'act_only' as const,
          basePatch: null,
          isActive: p.overrideAction !== 'unused',
          chain: resolveOutputSignalChain(p, devicesById),
        }))
        .sort(
          (a, b) =>
            a.patch.outputNumber - b.patch.outputNumber || a.patch.sortOrder - b.patch.sortOrder,
        );
      return { act, inputs, outputs };
    }

    const inputOverrideByBaseId = new Map<string, EventInputPatch>();
    const guestInputs: EventInputPatch[] = [];
    for (const p of ownInputs) {
      if (p.basePatchId) inputOverrideByBaseId.set(p.basePatchId, p);
      else guestInputs.push(p);
    }

    const effectiveInputs: EffectiveInputPatch[] = [];
    for (const base of baseInputs) {
      const ov = inputOverrideByBaseId.get(base.id);
      if (!ov) {
        effectiveInputs.push({
          patch: base,
          origin: 'inherited_base',
          basePatch: base,
          isActive: true,
          chain: resolveInputSignalChain(base, devicesById),
        });
      } else if (ov.overrideAction === 'unused') {
        effectiveInputs.push({
          patch: {
            ...base,
            ...ov,
            channelNumber: base.channelNumber,
            sourceName: ov.sourceName || base.sourceName,
          },
          origin: 'unused_base',
          basePatch: base,
          isActive: false,
          chain: resolveInputSignalChain(base, devicesById),
        });
      } else {
        effectiveInputs.push({
          patch: ov,
          origin: 'overridden_base',
          basePatch: base,
          isActive: true,
          chain: resolveInputSignalChain(ov, devicesById),
        });
      }
    }
    for (const guest of guestInputs) {
      effectiveInputs.push({
        patch: guest,
        origin: 'act_only',
        basePatch: null,
        isActive: guest.overrideAction !== 'unused',
        chain: resolveInputSignalChain(guest, devicesById),
      });
    }
    effectiveInputs.sort(
      (a, b) =>
        a.patch.channelNumber - b.patch.channelNumber || a.patch.sortOrder - b.patch.sortOrder,
    );

    const outputOverrideByBaseId = new Map<string, EventOutputPatch>();
    const guestOutputs: EventOutputPatch[] = [];
    for (const p of ownOutputs) {
      if (p.basePatchId) outputOverrideByBaseId.set(p.basePatchId, p);
      else guestOutputs.push(p);
    }

    const effectiveOutputs: EffectiveOutputPatch[] = [];
    for (const base of baseOutputs) {
      const ov = outputOverrideByBaseId.get(base.id);
      if (!ov) {
        effectiveOutputs.push({
          patch: base,
          origin: 'inherited_base',
          basePatch: base,
          isActive: true,
          chain: resolveOutputSignalChain(base, devicesById),
        });
      } else if (ov.overrideAction === 'unused') {
        effectiveOutputs.push({
          patch: {
            ...base,
            ...ov,
            outputNumber: base.outputNumber,
            busName: ov.busName || base.busName,
          },
          origin: 'unused_base',
          basePatch: base,
          isActive: false,
          chain: resolveOutputSignalChain(base, devicesById),
        });
      } else {
        effectiveOutputs.push({
          patch: ov,
          origin: 'overridden_base',
          basePatch: base,
          isActive: true,
          chain: resolveOutputSignalChain(ov, devicesById),
        });
      }
    }
    for (const guest of guestOutputs) {
      effectiveOutputs.push({
        patch: guest,
        origin: 'act_only',
        basePatch: null,
        isActive: guest.overrideAction !== 'unused',
        chain: resolveOutputSignalChain(guest, devicesById),
      });
    }
    effectiveOutputs.sort(
      (a, b) =>
        a.patch.outputNumber - b.patch.outputNumber || a.patch.sortOrder - b.patch.sortOrder,
    );

    return { act, inputs: effectiveInputs, outputs: effectiveOutputs };
  });
}
