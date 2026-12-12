// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Side-by-side multi-act Festival Changeover Matrix builder (`buildFestivalChangeoverMatrix`),
 * comparing effective input and output channels across `festival_base` and all acts.
 */

import type { ItemModel } from '../types/catalog.js';
import { formatPatchStandDisplay, resolveEffectiveActPatches } from './effective-patch.js';
import type {
  ChangeoverMatrixCell,
  ChangeoverMatrixRow,
  EventAct,
  EventInputPatch,
  EventOutputPatch,
  EventPatchDevice,
  FestivalChangeoverMatrix,
} from './types.js';

function describeInputDiff(
  base: EventInputPatch,
  cur: EventInputPatch,
  modelsById: ReadonlyMap<string, ItemModel>,
): string[] {
  const diffs: string[] = [];
  if (base.sourceName !== cur.sourceName) diffs.push('Source');
  if (base.gearModelId !== cur.gearModelId || base.gearOwner !== cur.gearOwner) {
    const name = cur.gearModelId ? (modelsById.get(cur.gearModelId)?.name ?? 'Mic') : 'No mic';
    diffs.push(`Mic -> ${name}`);
  }
  if (base.phantom48v !== cur.phantom48v) diffs.push(cur.phantom48v ? '+48V ON' : '48V OFF');
  if (
    base.standType !== cur.standType ||
    base.standNote !== cur.standNote ||
    base.sharedStandWithPatchId !== cur.sharedStandWithPatchId
  ) {
    diffs.push('Stand');
  }
  if (
    base.entryDeviceId !== cur.entryDeviceId ||
    base.entryChannel !== cur.entryChannel ||
    base.mixerChannel !== cur.mixerChannel
  ) {
    diffs.push('Route');
  }
  return diffs;
}

function describeOutputDiff(
  base: EventOutputPatch,
  cur: EventOutputPatch,
  modelsById: ReadonlyMap<string, ItemModel>,
): string[] {
  const diffs: string[] = [];
  if (base.busName !== cur.busName || base.destinationLabel !== cur.destinationLabel) {
    diffs.push('Bus/Dest');
  }
  if (base.destinationModelId !== cur.destinationModelId) {
    const name = cur.destinationModelId
      ? (modelsById.get(cur.destinationModelId)?.name ?? 'Gear')
      : 'None';
    diffs.push(`Gear -> ${name}`);
  }
  if (
    base.mixerOutputLabel !== cur.mixerOutputLabel ||
    base.returnDeviceId !== cur.returnDeviceId ||
    base.returnChannel !== cur.returnChannel
  ) {
    diffs.push('Route');
  }
  return diffs;
}

/**
 * Builds the side-by-side Festival Changeover Matrix across all acts on an event,
 * highlighting per-channel swaps, guest additions, and unused house slots.
 */
export function buildFestivalChangeoverMatrix(
  acts: readonly EventAct[],
  devices: readonly EventPatchDevice[],
  inputPatches: readonly EventInputPatch[],
  outputPatches: readonly EventOutputPatch[],
  modelsById: ReadonlyMap<string, ItemModel>,
): FestivalChangeoverMatrix {
  const resolved = resolveEffectiveActPatches(acts, devices, inputPatches, outputPatches);
  const orderedActs = resolved.map((r) => r.act);
  const refEntry = resolved[0] ?? null;

  const inputSlots = new Set<number>();
  const outputSlots = new Set<number>();
  for (const r of resolved) {
    for (const i of r.inputs) inputSlots.add(i.patch.channelNumber);
    for (const o of r.outputs) outputSlots.add(o.patch.outputNumber);
  }

  const inputRows: ChangeoverMatrixRow[] = [...inputSlots]
    .sort((a, b) => a - b)
    .map((ch) => {
      const refInput = refEntry?.inputs.find((i) => i.patch.channelNumber === ch) ?? null;
      const cellsByActId: Record<string, ChangeoverMatrixCell> = {};
      let hasAnyChange = false;

      for (const r of resolved) {
        const eff = r.inputs.find((i) => i.patch.channelNumber === ch) ?? null;
        if (!eff) {
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: 'empty',
            label: '—',
            detail: '',
            changes: [],
          };
          continue;
        }
        const gearName = eff.patch.gearModelId
          ? (modelsById.get(eff.patch.gearModelId)?.name ?? '')
          : '';
        const ownerSuffix = eff.patch.gearOwner !== 'ours' ? ` (${eff.patch.gearOwner})` : '';
        const standText = formatPatchStandDisplay(eff.patch, r.inputs);
        const detail = [
          gearName
            ? `${gearName}${ownerSuffix}`
            : eff.patch.gearOwner !== 'ours'
              ? eff.patch.gearOwner
              : '',
          eff.patch.phantom48v ? '48V' : '',
          standText !== 'Handheld' ? standText : '',
        ]
          .filter(Boolean)
          .join(' · ');

        if (r.act.actKind === 'festival_base') {
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: 'base',
            label: eff.patch.sourceName || `Ch ${ch}`,
            detail,
            changes: [],
          };
        } else if (eff.origin === 'unused_base') {
          hasAnyChange = true;
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: 'unused',
            label: eff.patch.sourceName || `Ch ${ch}`,
            detail: 'Unused this act',
            changes: ['Unused'],
          };
        } else if (eff.origin === 'inherited_base') {
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: 'unchanged',
            label: eff.patch.sourceName || `Ch ${ch}`,
            detail,
            changes: [],
          };
        } else if (eff.origin === 'overridden_base' && eff.basePatch) {
          hasAnyChange = true;
          const changes = describeInputDiff(eff.basePatch, eff.patch, modelsById);
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: 'changed',
            label: eff.patch.sourceName || `Ch ${ch}`,
            detail,
            changes: changes.length > 0 ? changes : ['Override'],
          };
        } else if (refInput && r.act.id !== refEntry?.act.id) {
          const diffs = describeInputDiff(refInput.patch, eff.patch, modelsById);
          const changed = diffs.length > 0;
          if (changed) hasAnyChange = true;
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: changed ? 'changed' : 'unchanged',
            label: eff.patch.sourceName || `Ch ${ch}`,
            detail,
            changes: diffs,
          };
        } else {
          if (r.act.id !== refEntry?.act.id) hasAnyChange = true;
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: r.act.id === refEntry?.act.id ? 'base' : 'added',
            label: eff.patch.sourceName || `Ch ${ch}`,
            detail,
            changes: r.act.id === refEntry?.act.id ? [] : ['Guest'],
          };
        }
      }

      return {
        kind: 'input',
        slotNumber: ch,
        baseLabel: refInput?.patch.sourceName || `Ch ${ch}`,
        cellsByActId,
        hasAnyChange,
      };
    });

  const outputRows: ChangeoverMatrixRow[] = [...outputSlots]
    .sort((a, b) => a - b)
    .map((outNum) => {
      const refOut = refEntry?.outputs.find((o) => o.patch.outputNumber === outNum) ?? null;
      const cellsByActId: Record<string, ChangeoverMatrixCell> = {};
      let hasAnyChange = false;

      for (const r of resolved) {
        const eff = r.outputs.find((o) => o.patch.outputNumber === outNum) ?? null;
        if (!eff) {
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: 'empty',
            label: '—',
            detail: '',
            changes: [],
          };
          continue;
        }
        const destModelName = eff.patch.destinationModelId
          ? (modelsById.get(eff.patch.destinationModelId)?.name ?? '')
          : '';
        const detail = [eff.patch.destinationLabel, destModelName].filter(Boolean).join(' · ');

        if (r.act.actKind === 'festival_base') {
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: 'base',
            label: eff.patch.busName || `Out ${outNum}`,
            detail,
            changes: [],
          };
        } else if (eff.origin === 'unused_base') {
          hasAnyChange = true;
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: 'unused',
            label: eff.patch.busName || `Out ${outNum}`,
            detail: 'Unused this act',
            changes: ['Unused'],
          };
        } else if (eff.origin === 'inherited_base') {
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: 'unchanged',
            label: eff.patch.busName || `Out ${outNum}`,
            detail,
            changes: [],
          };
        } else if (eff.origin === 'overridden_base' && eff.basePatch) {
          hasAnyChange = true;
          const changes = describeOutputDiff(eff.basePatch, eff.patch, modelsById);
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: 'changed',
            label: eff.patch.busName || `Out ${outNum}`,
            detail,
            changes: changes.length > 0 ? changes : ['Override'],
          };
        } else if (refOut && r.act.id !== refEntry?.act.id) {
          const diffs = describeOutputDiff(refOut.patch, eff.patch, modelsById);
          const changed = diffs.length > 0;
          if (changed) hasAnyChange = true;
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: changed ? 'changed' : 'unchanged',
            label: eff.patch.busName || `Out ${outNum}`,
            detail,
            changes: diffs,
          };
        } else {
          if (r.act.id !== refEntry?.act.id) hasAnyChange = true;
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: r.act.id === refEntry?.act.id ? 'base' : 'added',
            label: eff.patch.busName || `Out ${outNum}`,
            detail,
            changes: r.act.id === refEntry?.act.id ? [] : ['Guest'],
          };
        }
      }

      return {
        kind: 'output',
        slotNumber: outNum,
        baseLabel: refOut?.patch.busName || `Out ${outNum}`,
        cellsByActId,
        hasAnyChange,
      };
    });

  return { acts: orderedActs, inputRows, outputRows };
}
