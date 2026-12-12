// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Deterministic live hardware validation for Event Patch Lists (`validateEventPatches`):
 * checks device upstream cycles, per-act routing/48V/connector/shared-stand rules,
 * cable length verdicts, and pack-list shortfalls.
 */

import { DEFAULT_CONNECTOR_TYPES, DEFAULT_SIGNAL_TYPES } from '../interconnect/defaults.js';
import type { ConnectorTypeRecord, SignalTypeRecord } from '../interconnect/types.js';
import type { ItemModel } from '../types/catalog.js';
import { resolveEffectiveActPatches } from './effective-patch.js';
import type {
  EventAct,
  EventInputPatch,
  EventOutputPatch,
  EventPatchDevice,
  EventPatchRollup,
  PatchValidationIssue,
  PatchValidationSeverity,
} from './types.js';
import { validateSingleActPatches } from './validation-act.js';

const SEVERITY_ORDER: Record<PatchValidationSeverity, number> = {
  error: 0,
  warning: 1,
  info: 2,
};

const NON_STAND_MOUNT_TYPES = new Set(['clip_clamp', 'stereo_bar', 'custom']);

/** Inputs required by `validateEventPatches`. */
export interface ValidateEventPatchesInput {
  readonly acts: readonly EventAct[];
  readonly devices: readonly EventPatchDevice[];
  readonly inputPatches: readonly EventInputPatch[];
  readonly outputPatches: readonly EventOutputPatch[];
  readonly models: readonly ItemModel[];
  readonly rollup: EventPatchRollup;
  readonly connectorTypes?: readonly ConnectorTypeRecord[];
  readonly signalTypes?: readonly SignalTypeRecord[];
}

/**
 * Evaluates all hardware, routing, 48V phantom, connector, shared-stand, cable, and pack-list
 * rules across every act on an event, sorted by severity (`error` → `warning` → `info`).
 */
export function validateEventPatches(
  input: ValidateEventPatchesInput,
): readonly PatchValidationIssue[] {
  const issues: PatchValidationIssue[] = [];
  const modelsById = new Map(input.models.map((m) => [m.id, m]));
  const devicesById = new Map(input.devices.map((d) => [d.id, d]));
  const connectors = input.connectorTypes ?? DEFAULT_CONNECTOR_TYPES;
  const sigLabelById = new Map(
    (input.signalTypes ?? DEFAULT_SIGNAL_TYPES).map((s) => [s.id, s.label]),
  );
  const sigLabel = (id: string) => sigLabelById.get(id) ?? id;

  // 1. Check device upstream cycles
  for (const dev of input.devices) {
    if (!dev.upstreamDeviceId) continue;
    const seen = new Set<string>([dev.id]);
    let cur: string | null = dev.upstreamDeviceId;
    while (cur) {
      if (seen.has(cur)) {
        issues.push({
          severity: 'error',
          code: 'device_upstream_cycle',
          actId: null,
          actName: null,
          patchKind: 'device',
          patchId: null,
          deviceId: dev.id,
          message: `Device "${dev.label}" has a circular upstream connection.`,
        });
        break;
      }
      seen.add(cur);
      cur = devicesById.get(cur)?.upstreamDeviceId ?? null;
    }
  }

  // 2. Per-act input & output hardware validation
  const resolvedAll = resolveEffectiveActPatches(
    input.acts,
    input.devices,
    input.inputPatches,
    input.outputPatches,
  );
  const regularActs = resolvedAll.filter((r) => r.act.actKind === 'act');
  const evaluatedActs = regularActs.length > 0 ? regularActs : resolvedAll;

  for (const actEntry of evaluatedActs) {
    validateSingleActPatches({
      actEntry,
      devicesById,
      modelsById,
      connectors,
      issues,
    });
  }

  // 3. Cable length / stock / connector-caveat diagnostics from rollup
  for (const run of input.rollup.cableRuns) {
    const patchKind: PatchValidationIssue['patchKind'] =
      run.deviceId && !run.patchId ? 'device' : run.runId.startsWith('out:') ? 'output' : 'input';
    const signalText = sigLabel(run.signalType);
    if (run.packedMatch.status === 'too_short') {
      issues.push({
        severity: 'warning',
        code: 'cable_too_short',
        actId: run.actId,
        actName: run.actName,
        patchKind,
        patchId: run.patchId,
        deviceId: run.deviceId,
        message: `${run.label} needs ${run.requiredLengthFt} ft (${signalText}), longest packed matching cable is ${Math.round((run.packedMatch.longestAvailableFt ?? 0) * 10) / 10} ft.`,
      });
    } else if (run.packedMatch.status === 'missing') {
      issues.push({
        severity: 'warning',
        code: 'cable_missing',
        actId: run.actId,
        actName: run.actName,
        patchKind,
        patchId: run.patchId,
        deviceId: run.deviceId,
        message: `${run.label} (${run.requiredLengthFt} ft ${signalText}) has no matching cable on the Event Pack List.`,
      });
    } else if (run.packedMatch.status === 'oversized_warning') {
      issues.push({
        severity: 'info',
        code: 'cable_oversized',
        actId: run.actId,
        actName: run.actName,
        patchKind,
        patchId: run.patchId,
        deviceId: run.deviceId,
        message: `${run.label} (${run.requiredLengthFt} ft needed) allocated oversized ${Math.round((run.packedMatch.allocatedLengthFt ?? 0) * 10) / 10} ft cable (${run.packedMatch.matchedModelName ?? 'cable'}).`,
      });
    }
    if (run.packedMatch.connectorWarning) {
      issues.push({
        severity: 'warning',
        code: 'connector_warning',
        actId: run.actId,
        actName: run.actName,
        patchKind,
        patchId: run.patchId,
        deviceId: run.deviceId,
        message: `${run.label} allocated "${run.packedMatch.matchedModelName ?? 'cable'}" with a connector caveat — verify balanced/unbalanced or locking fit.`,
      });
    }
  }

  // 4. Pack-list shortfalls (gear & stands)
  for (const g of input.rollup.gearDemand) {
    if (g.deltaToAdd > 0) {
      issues.push({
        severity: 'warning',
        code: 'pack_list_shortfall',
        actId: null,
        actName: null,
        patchKind: 'event',
        patchId: null,
        deviceId: null,
        message: `Patch List needs ${g.peakNeededQty}× ${g.modelName} (${g.packedQty} on Pack List — add ${g.deltaToAdd}).`,
      });
    }
  }
  for (const st of input.rollup.standDemand) {
    if (st.deltaToAdd > 0) {
      const standDesc = NON_STAND_MOUNT_TYPES.has(st.standType)
        ? st.label
        : st.label.toLowerCase().includes('stand')
          ? st.peakNeededQty === 1
            ? st.label
            : st.label.replace(/Stand\b/i, 'Stands')
          : `${st.label} stand${st.peakNeededQty === 1 ? '' : 's'}`;
      issues.push({
        severity: 'warning',
        code: 'pack_list_shortfall',
        actId: null,
        actName: null,
        patchKind: 'event',
        patchId: null,
        deviceId: null,
        message: `Patch List needs ${st.peakNeededQty}× ${standDesc} (${st.packedMatchingQty} matching on Pack List).`,
      });
    }
  }

  return issues.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}
