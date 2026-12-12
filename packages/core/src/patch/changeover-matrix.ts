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
  EffectiveInputPatch,
  EffectiveOutputPatch,
  EventAct,
  EventInputPatch,
  EventOutputPatch,
  EventPatchDevice,
  FestivalChangeoverMatrix,
} from './types.js';

function describeInputDiff(
  base: EffectiveInputPatch,
  cur: EffectiveInputPatch,
  modelsById: ReadonlyMap<string, ItemModel>,
): string[] {
  const b = base.patch;
  const c = cur.patch;
  const diffs: string[] = [];
  if (b.sourceName !== c.sourceName) diffs.push('Source');
  if (b.gearModelId !== c.gearModelId || b.gearOwner !== c.gearOwner) {
    const name = c.gearModelId ? (modelsById.get(c.gearModelId)?.name ?? 'Mic') : 'No mic';
    diffs.push(`Mic → ${name}`);
  }
  if (b.phantom48v !== c.phantom48v) diffs.push(c.phantom48v ? '+48V ON' : '48V OFF');
  if (
    b.standType !== c.standType ||
    b.standNote !== c.standNote ||
    b.standOwner !== c.standOwner ||
    b.sharedStandWithPatchId !== c.sharedStandWithPatchId
  ) {
    diffs.push('Stand');
  }
  if (base.chain.summary !== cur.chain.summary) {
    diffs.push('Route');
  }
  if (
    b.cableLengthFt !== c.cableLengthFt ||
    b.cableModelId !== c.cableModelId ||
    b.signalType !== c.signalType
  ) {
    diffs.push('Cable');
  }
  return diffs;
}

function describeOutputDiff(
  base: EffectiveOutputPatch,
  cur: EffectiveOutputPatch,
  modelsById: ReadonlyMap<string, ItemModel>,
): string[] {
  const b = base.patch;
  const c = cur.patch;
  const diffs: string[] = [];
  if (b.busName !== c.busName || b.destinationLabel !== c.destinationLabel) {
    diffs.push('Bus/Dest');
  }
  if (b.destinationModelId !== c.destinationModelId || b.destinationOwner !== c.destinationOwner) {
    const name = c.destinationModelId
      ? (modelsById.get(c.destinationModelId)?.name ?? 'Gear')
      : 'None';
    diffs.push(`Gear → ${name}`);
  }
  if (base.chain.summary !== cur.chain.summary || b.mixerOutputLabel !== c.mixerOutputLabel) {
    diffs.push('Route');
  }
  if (
    b.cableLengthFt !== c.cableLengthFt ||
    b.cableModelId !== c.cableModelId ||
    b.signalType !== c.signalType
  ) {
    diffs.push('Cable');
  }
  return diffs;
}

/**
 * Builds the side-by-side Festival Changeover Matrix across all acts on an event,
 * highlighting per-channel swaps, guest additions, routing chains, and unused house slots.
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
        const matches = r.inputs.filter((i) => i.patch.channelNumber === ch);
        const activeMatches = matches.filter((m) => m.isActive);
        const eff = activeMatches[0] ?? matches[0] ?? null;
        if (!eff) {
          if (refInput && r.act.id !== refEntry?.act.id) hasAnyChange = true;
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: 'empty',
            label: '—',
            detail: '',
            changes: [],
          };
          continue;
        }
        const extraActive = activeMatches.slice(1);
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
        const route = eff.chain.hops.length > 0 ? eff.chain.summary : '';
        const baseLabel = eff.patch.sourceName || `Ch ${ch}`;
        const label =
          extraActive.length > 0
            ? `${baseLabel} / ${extraActive.map((m) => m.patch.sourceName || `Ch ${ch}`).join(' / ')}`
            : baseLabel;
        const dupTag = extraActive.length > 0 ? ['Duplicate Slot'] : [];

        if (r.act.actKind === 'festival_base') {
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: 'base',
            label,
            detail,
            ...(route ? { route } : {}),
            changes: dupTag,
          };
        } else if (eff.origin === 'unused_base' && extraActive.length === 0) {
          hasAnyChange = true;
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: 'unused',
            label,
            detail: 'Unused this act',
            ...(route ? { route } : {}),
            changes: ['Unused'],
          };
        } else if (eff.origin === 'inherited_base' && extraActive.length === 0) {
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: 'unchanged',
            label,
            detail,
            ...(route ? { route } : {}),
            changes: [],
          };
        } else if (eff.origin === 'overridden_base' && refInput) {
          hasAnyChange = true;
          const changes = [...describeInputDiff(refInput, eff, modelsById), ...dupTag];
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: 'changed',
            label,
            detail,
            ...(route ? { route } : {}),
            changes: changes.length > 0 ? changes : ['Override'],
          };
        } else if (refInput && r.act.id !== refEntry?.act.id) {
          const diffs = [...describeInputDiff(refInput, eff, modelsById), ...dupTag];
          const changed = diffs.length > 0;
          if (changed) hasAnyChange = true;
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: changed ? 'changed' : 'unchanged',
            label,
            detail,
            ...(route ? { route } : {}),
            changes: diffs,
          };
        } else {
          if (r.act.id !== refEntry?.act.id || dupTag.length > 0) hasAnyChange = true;
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: r.act.id === refEntry?.act.id ? 'base' : 'added',
            label,
            detail,
            ...(route ? { route } : {}),
            changes: r.act.id === refEntry?.act.id ? dupTag : ['Guest', ...dupTag],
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
        const matches = r.outputs.filter((o) => o.patch.outputNumber === outNum);
        const activeMatches = matches.filter((m) => m.isActive);
        const eff = activeMatches[0] ?? matches[0] ?? null;
        if (!eff) {
          if (refOut && r.act.id !== refEntry?.act.id) hasAnyChange = true;
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: 'empty',
            label: '—',
            detail: '',
            changes: [],
          };
          continue;
        }
        const extraActive = activeMatches.slice(1);
        const destModelName = eff.patch.destinationModelId
          ? (modelsById.get(eff.patch.destinationModelId)?.name ?? '')
          : '';
        const destOwnerSuffix =
          eff.patch.destinationOwner !== 'ours' ? ` (${eff.patch.destinationOwner})` : '';
        const destDisplay = destModelName
          ? `${destModelName}${destOwnerSuffix}`
          : eff.patch.destinationOwner !== 'ours'
            ? eff.patch.destinationOwner
            : '';
        const detail = [eff.patch.destinationLabel, destDisplay].filter(Boolean).join(' · ');
        const route = eff.chain.hops.length > 0 ? eff.chain.summary : '';
        const baseLabel = eff.patch.busName || `Out ${outNum}`;
        const label =
          extraActive.length > 0
            ? `${baseLabel} / ${extraActive.map((m) => m.patch.busName || `Out ${outNum}`).join(' / ')}`
            : baseLabel;
        const dupTag = extraActive.length > 0 ? ['Duplicate Slot'] : [];

        if (r.act.actKind === 'festival_base') {
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: 'base',
            label,
            detail,
            ...(route ? { route } : {}),
            changes: dupTag,
          };
        } else if (eff.origin === 'unused_base' && extraActive.length === 0) {
          hasAnyChange = true;
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: 'unused',
            label,
            detail: 'Unused this act',
            ...(route ? { route } : {}),
            changes: ['Unused'],
          };
        } else if (eff.origin === 'inherited_base' && extraActive.length === 0) {
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: 'unchanged',
            label,
            detail,
            ...(route ? { route } : {}),
            changes: [],
          };
        } else if (eff.origin === 'overridden_base' && refOut) {
          hasAnyChange = true;
          const changes = [...describeOutputDiff(refOut, eff, modelsById), ...dupTag];
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: 'changed',
            label,
            detail,
            ...(route ? { route } : {}),
            changes: changes.length > 0 ? changes : ['Override'],
          };
        } else if (refOut && r.act.id !== refEntry?.act.id) {
          const diffs = [...describeOutputDiff(refOut, eff, modelsById), ...dupTag];
          const changed = diffs.length > 0;
          if (changed) hasAnyChange = true;
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: changed ? 'changed' : 'unchanged',
            label,
            detail,
            ...(route ? { route } : {}),
            changes: diffs,
          };
        } else {
          if (r.act.id !== refEntry?.act.id || dupTag.length > 0) hasAnyChange = true;
          cellsByActId[r.act.id] = {
            actId: r.act.id,
            status: r.act.id === refEntry?.act.id ? 'base' : 'added',
            label,
            detail,
            ...(route ? { route } : {}),
            changes: r.act.id === refEntry?.act.id ? dupTag : ['Guest', ...dupTag],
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
