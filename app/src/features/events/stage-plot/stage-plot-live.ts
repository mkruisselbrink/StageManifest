// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure client-side live Stage Plot verification helper so cable lengths,
 * multi-tap stringer dots, and AC Power Circuit loads update instantaneously
 * while dragging or editing `draftPlot` (before clicking Save).
 */

import {
  computeTwoPointUnderlaySize,
  getRunCableCount,
  renderStagePlotSvg,
  resolveEffectiveActPatches,
  verifyEventStagePlots,
  type BulkStock,
  type ConnectorTypeRecord,
  type EffectiveStagePlot,
  type EventAct,
  type EventInputPatch,
  type EventItem,
  type EventOutputPatch,
  type EventPatchSheetPayload,
  type EventStagePlot,
  type EventStagePlotVerification,
  type InventoryCableSupply,
  type ItemModel,
  type StagePlotCableLabelMode,
  type StagePlotViewMode,
} from '@stagemanifest/core';
import type { AppStateStore, EventStagePlotsResponse } from '@stagemanifest/state';
import { downloadTextFile } from 'stagebus/utils';
import type { HiddenBaseItemSummary } from './stage-plot-settings.js';

/** Builds `InventoryCableSupply[]` from event pack items (falling back to warehouse bulk stock). */
function buildClientCableSupply(
  eventItems: readonly EventItem[],
  models: readonly ItemModel[],
  bulkStock: readonly BulkStock[],
): readonly InventoryCableSupply[] {
  const modelsById = new Map(models.map((m) => [m.id, m]));
  const packedQty = new Map<string, number>();
  for (const it of eventItems) {
    packedQty.set(it.modelId, (packedQty.get(it.modelId) ?? 0) + it.quantity);
  }
  const supply: InventoryCableSupply[] = [];
  for (const [modelId, qty] of packedQty.entries()) {
    const model = modelsById.get(modelId);
    if (!model?.specs.interconnect || qty <= 0) continue;
    supply.push({
      modelId: model.id,
      modelName: model.name,
      quantity: qty,
      interconnect: model.specs.interconnect,
    });
  }
  if (supply.length === 0) {
    const stockQty = new Map<string, number>();
    for (const b of bulkStock) {
      stockQty.set(b.modelId, (stockQty.get(b.modelId) ?? 0) + b.quantity);
    }
    for (const [modelId, qty] of stockQty.entries()) {
      const model = modelsById.get(modelId);
      if (!model?.specs.interconnect || qty <= 0) continue;
      supply.push({
        modelId: model.id,
        modelName: model.name,
        quantity: qty,
        interconnect: model.specs.interconnect,
      });
    }
  }
  return supply;
}

/** Runs live client-side `verifyEventStagePlots` with `draftPlot` substituted for its act. */
export function computeLiveStagePlotVerification(input: {
  readonly eventId: string;
  readonly acts: readonly EventAct[];
  readonly savedPlots: readonly EventStagePlot[];
  readonly draftPlot: EventStagePlot;
  readonly eventItems: readonly EventItem[];
  readonly models: readonly ItemModel[];
  readonly bulkStock: readonly BulkStock[];
  readonly connectors: readonly ConnectorTypeRecord[];
}): EventStagePlotVerification {
  const mergedPlots = input.savedPlots.some((p) => p.actId === input.draftPlot.actId)
    ? input.savedPlots.map((p) => (p.actId === input.draftPlot.actId ? input.draftPlot : p))
    : [...input.savedPlots, input.draftPlot];

  const cableSupply = buildClientCableSupply(input.eventItems, input.models, input.bulkStock);
  return verifyEventStagePlots({
    eventId: input.eventId,
    acts: input.acts,
    plots: mergedPlots,
    models: input.models,
    cableSupply,
    connectors: input.connectors,
  });
}

/** Suggested power gear/cord addition to sync Stage Plot AC needs into Event Pack List. */
export interface MissingPowerPackItem {
  readonly modelId: string;
  readonly modelName: string;
  readonly deltaQty: number;
}

/** Computes missing power strips/PDUs and AC extension/stringer cords referenced on the Stage Plot. */
export function computeMissingPowerPackItems(input: {
  readonly plot: EventStagePlot;
  readonly eventItems: readonly EventItem[];
  readonly models: readonly ItemModel[];
  readonly runVerifications: EventStagePlotVerification['runs'];
}): readonly MissingPowerPackItem[] {
  const modelsById = new Map(input.models.map((m) => [m.id, m]));
  const neededByModel = new Map<string, number>();

  for (const node of input.plot.nodes.items) {
    if (node.kind === 'power_distro' && node.modelId && node.owner === 'ours') {
      neededByModel.set(node.modelId, (neededByModel.get(node.modelId) ?? 0) + 1);
    }
  }
  for (const run of input.plot.cableRuns.items) {
    if (run.kind === 'power' && run.cordOwner === 'ours' && run.cableModelId) {
      const qty = getRunCableCount(run);
      neededByModel.set(run.cableModelId, (neededByModel.get(run.cableModelId) ?? 0) + qty);
    }
  }
  // For unmatched power runs with no explicit cableModelId, suggest shortest catalog AC cord that covers length
  const acCordModels = input.models
    .filter(
      (m) =>
        m.specs.interconnect?.signalTypes.includes('power-ac') &&
        (m.specs.interconnect.lengthFt ?? 0) > 0,
    )
    .sort((a, b) => (a.specs.interconnect?.lengthFt ?? 0) - (b.specs.interconnect?.lengthFt ?? 0));

  for (const rv of input.runVerifications) {
    if (rv.kind !== 'power' || rv.status === 'ok') continue;
    const run = input.plot.cableRuns.items.find((r) => r.id === rv.runId);
    if (!run || run.cordOwner !== 'ours' || run.cableModelId) continue;
    const match = acCordModels.find(
      (m) => (m.specs.interconnect?.lengthFt ?? 0) >= rv.length.roundedUpFt,
    );
    if (match) {
      const qty = getRunCableCount(run);
      neededByModel.set(match.id, (neededByModel.get(match.id) ?? 0) + qty);
    }
  }

  const packedByModel = new Map<string, number>();
  for (const it of input.eventItems) {
    packedByModel.set(it.modelId, (packedByModel.get(it.modelId) ?? 0) + it.quantity);
  }

  const missing: MissingPowerPackItem[] = [];
  for (const [modelId, needed] of neededByModel.entries()) {
    const have = packedByModel.get(modelId) ?? 0;
    if (needed > have) {
      const m = modelsById.get(modelId);
      if (m) missing.push({ modelId, modelName: m.name, deltaQty: needed - have });
    }
  }
  return missing;
}

/** Persists a draft Stage Plot via `saveEventStagePlot`. */
export function saveStagePlotDraft(
  store: AppStateStore,
  eventId: string,
  actId: string,
  draft: EventStagePlot,
): Promise<EventStagePlotsResponse> {
  return store.events.saveEventStagePlot(eventId, actId, {
    widthFt: draft.widthFt,
    depthFt: draft.depthFt,
    fohDepthFt: draft.fohDepthFt,
    leftWingFt: draft.leftWingFt ?? 0,
    rightWingFt: draft.rightWingFt ?? 0,
    backstageDepthFt: draft.backstageDepthFt ?? 0,
    displayUnit: draft.displayUnit,
    gridSizeFt: draft.gridSizeFt,
    underlayAttachmentId: draft.underlayAttachmentId,
    underlayConfig: draft.underlayConfig,
    nodes: draft.nodes.items,
    powerDrops: draft.powerDrops.items,
    cableRuns: draft.cableRuns.items,
    suppressedBaseIds: draft.suppressedBaseIds,
    notes: draft.notes,
  });
}

/** Uploads a floorplan image/SVG attachment and returns the updated draft underlay patch. */
export async function uploadStagePlotUnderlay(
  store: AppStateStore,
  eventId: string,
  file: File,
  widthFt: number,
  depthFt: number,
): Promise<Pick<EventStagePlot, 'underlayAttachmentId' | 'underlayConfig'>> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = file.type === 'image/svg+xml' ? 'other' : 'photo';
  const { attachment } = await store.units.uploadAttachment(
    'event',
    eventId,
    kind,
    file.name,
    bytes,
    file.type || 'image/png',
  );
  return {
    underlayAttachmentId: attachment.id,
    underlayConfig: {
      opacity: 0.45,
      locked: false,
      offsetXFt: 0,
      offsetYFt: 0,
      widthFt,
      heightFt: depthFt,
      calibration: null,
    },
  };
}

/** Adds missing Stage Plot power distros and AC cords into the Event Pack List. */
export async function syncMissingPowerToPackList(
  store: AppStateStore,
  eventId: string,
  items: readonly MissingPowerPackItem[],
): Promise<void> {
  for (const item of items) {
    await store.events.addEventItem(eventId, {
      modelId: item.modelId,
      quantity: item.deltaQty,
      source: 'manual',
      notes: 'Synced from Stage Plot AC Power Schedule',
    });
  }
}

/** Downloads a deterministic vector SVG export for the active Stage Plot. */
export function downloadStagePlotSvg(
  eff: EffectiveStagePlot,
  opts: {
    readonly plotMode: StagePlotViewMode;
    readonly cableLabelMode: StagePlotCableLabelMode;
    readonly mixerDeviceIds?: ReadonlySet<string>;
    readonly runVerifications: EventStagePlotVerification['runs'];
    readonly circuits: EventStagePlotVerification['circuits'];
  },
): void {
  const svgText = renderStagePlotSvg(eff, {
    plotMode: opts.plotMode,
    cableLabelMode: opts.cableLabelMode,
    mixerDeviceIds: opts.mixerDeviceIds,
    runVerifications: opts.runVerifications,
    circuits: opts.circuits,
  });
  downloadTextFile(
    svgText,
    `stage-plot-${eff.actName.toLowerCase().replace(/\s+/g, '-')}.svg`,
    'image/svg+xml;charset=utf-8',
  );
}

/** Resolves effective active inputs & outputs for `actId` (including inherited Festival Base rows). */
export function resolveActiveActPatchLists(
  patchSheet: EventPatchSheetPayload | null,
  actId: string,
): { readonly inputs: readonly EventInputPatch[]; readonly outputs: readonly EventOutputPatch[] } {
  if (!patchSheet) return { inputs: [], outputs: [] };
  const resolved = resolveEffectiveActPatches(
    patchSheet.acts,
    patchSheet.devices,
    patchSheet.inputPatches,
    patchSheet.outputPatches,
  ).find((r) => r.act.id === actId);
  if (!resolved) {
    return {
      inputs: patchSheet.inputPatches.filter((p) => p.actId === actId),
      outputs: patchSheet.outputPatches.filter((p) => p.actId === actId),
    };
  }
  return {
    inputs: resolved.inputs.filter((i) => i.isActive).map((i) => i.patch),
    outputs: resolved.outputs.filter((o) => o.isActive).map((o) => o.patch),
  };
}

/** Lists hidden `festival_base` items suppressed on `draftPlot` for one-click Restore. */
export function listHiddenBaseItems(
  basePlot: EventStagePlot | null,
  draftPlot: EventStagePlot | null,
): readonly HiddenBaseItemSummary[] {
  if (!basePlot || !draftPlot || draftPlot.suppressedBaseIds.length === 0) return [];
  const sup = new Set(draftPlot.suppressedBaseIds);
  const list: HiddenBaseItemSummary[] = [];
  for (const n of basePlot.nodes.items) {
    if (sup.has(n.id)) list.push({ id: n.id, label: n.label, kindLabel: n.kind });
  }
  for (const d of basePlot.powerDrops.items) {
    if (sup.has(d.id)) list.push({ id: d.id, label: d.label, kindLabel: 'Power Drop' });
  }
  for (const r of basePlot.cableRuns.items) {
    if (sup.has(r.id)) list.push({ id: r.id, label: r.label || 'Cable Run', kindLabel: 'Cable' });
  }
  return list;
}

/** Applies 2-point scale calibration distance (honoring `ft` or `m`) to a draft plot's underlay. */
export function applyUnderlayCalibration(
  draftPlot: EventStagePlot,
  pending: { readonly p1Norm: { x: number; y: number }; readonly p2Norm: { x: number; y: number } },
  rawInput: string,
): EventStagePlot | null {
  if (!draftPlot.underlayConfig) return null;
  const raw = Number(rawInput);
  if (!Number.isFinite(raw) || raw <= 0) return null;
  const distFt = draftPlot.displayUnit === 'm' ? raw / 0.3048 : raw;
  const u = draftPlot.underlayConfig;
  const sized = computeTwoPointUnderlaySize({
    imageWidthPx: 1000,
    imageHeightPx: Math.round((u.heightFt / Math.max(1, u.widthFt)) * 1000),
    p1Norm: pending.p1Norm,
    p2Norm: pending.p2Norm,
    realDistanceFt: distFt,
  });
  if (!sized) return null;
  return {
    ...draftPlot,
    underlayConfig: {
      ...u,
      widthFt: sized.widthFt,
      heightFt: sized.heightFt,
      calibration: { p1Norm: pending.p1Norm, p2Norm: pending.p2Norm, realDistanceFt: distFt },
    },
  };
}

/** Handles floorplan file input upload, returning the underlay patch or emitting an error toast. */
export async function pickAndUploadUnderlay(
  store: AppStateStore,
  eventId: string,
  draft: EventStagePlot | null,
  e: Event,
  emitToast: (msg: string, variant: 'info' | 'success' | 'error') => void,
): Promise<Pick<EventStagePlot, 'underlayAttachmentId' | 'underlayConfig'> | null> {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file || !draft) return null;
  try {
    const patch = await uploadStagePlotUnderlay(store, eventId, file, draft.widthFt, draft.depthFt);
    emitToast('Floorplan underlay uploaded — click Calibrate Scale', 'success');
    return patch;
  } catch (err) {
    emitToast(err instanceof Error ? err.message : 'Underlay upload failed', 'error');
    return null;
  }
}

/** Imports WSS speaker positions into an act Stage Plot with toast feedback. */
export async function importWssSpeakersWithToast(
  store: AppStateStore,
  eventId: string,
  actId: string,
  emitToast: (msg: string, variant: 'info' | 'success' | 'error') => void,
) {
  try {
    const res = await store.events.importWssToStagePlot(eventId, actId);
    emitToast(`Imported ${res.importedCount} speaker positions from WSS`, 'success');
    return res;
  } catch (err) {
    emitToast(err instanceof Error ? err.message : 'WSS speaker import failed', 'error');
    return null;
  }
}

/** Creates a default "Main Set" act for an event with toast feedback on error. */
export async function createDefaultActWithToast(
  store: AppStateStore,
  eventId: string,
  emitToast: (msg: string, variant: 'info' | 'success' | 'error') => void,
): Promise<boolean> {
  try {
    await store.patch.createEventAct(eventId, { name: 'Main Set', actKind: 'act' });
    return true;
  } catch (err) {
    emitToast(err instanceof Error ? err.message : 'Failed to create act', 'error');
    return false;
  }
}

/** Precomputes live verification, missing power items, active patch lists, and underlay URL for `<sm-event-stage-plot-tab>`. */
export function buildStagePlotWorkspaceContext(input: {
  readonly eventId: string;
  readonly acts: readonly EventAct[];
  readonly activeAct: EventAct;
  readonly eff: EffectiveStagePlot;
  readonly draftPlot: EventStagePlot;
  readonly savedPlots: readonly EventStagePlot[];
  readonly patchSheet: EventPatchSheetPayload | null;
  readonly eventItems: readonly EventItem[];
  readonly models: readonly ItemModel[];
  readonly bulkStock: readonly BulkStock[];
  readonly connectors: readonly ConnectorTypeRecord[];
}) {
  const liveVer = computeLiveStagePlotVerification({
    eventId: input.eventId,
    acts: input.acts,
    savedPlots: input.savedPlots,
    draftPlot: input.draftPlot,
    eventItems: input.eventItems,
    models: input.models,
    bulkStock: input.bulkStock,
    connectors: input.connectors,
  });
  const actRunsVer = liveVer.runs.filter((r) => r.actId === input.activeAct.id);
  const actCircuits = liveVer.circuits.filter((c) => c.actId === input.activeAct.id);
  const missingPower = computeMissingPowerPackItems({
    plot: input.draftPlot,
    eventItems: input.eventItems,
    models: input.models,
    runVerifications: actRunsVer,
  });
  const { inputs: effInputs, outputs: effOutputs } = resolveActiveActPatchLists(
    input.patchSheet,
    input.activeAct.id,
  );
  const underlayUrl = input.eff.plot.underlayAttachmentId
    ? `/api/attachments/${encodeURIComponent(input.eff.plot.underlayAttachmentId)}/file`
    : '';
  return { liveVer, actRunsVer, actCircuits, missingPower, effInputs, effOutputs, underlayUrl };
}

/** Syncs missing AC power items to the event Pack List with toast feedback. */
export async function syncMissingPowerWithToast(
  store: AppStateStore,
  eventId: string,
  missing: readonly MissingPowerPackItem[],
  emitToast: (msg: string, variant: 'info' | 'success' | 'error') => void,
): Promise<boolean> {
  try {
    await syncMissingPowerToPackList(store, eventId, missing);
    const n = missing.length;
    emitToast(`Synced ${n} power item${n === 1 ? '' : 's'} to Pack List`, 'success');
    return true;
  } catch (err) {
    emitToast(err instanceof Error ? err.message : 'Power sync failed', 'error');
    return false;
  }
}
